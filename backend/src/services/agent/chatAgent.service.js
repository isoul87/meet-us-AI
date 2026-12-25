/** @format */

const { GoogleGenAI, Type } = require("@google/genai");
const { prisma } = require("../../config/database");

let aiClient = null;
const getAiClient = () => {
  if (!process.env.GEMINI_API_KEY) return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return aiClient;
};

const chatToolDeclarations = [
  {
    name: "propose_chat_action",
    description:
      "Mengusulkan pembuatan reminder baru atau pembaruan status follow-up yang perlu disetujui pengguna sebelum disimpan.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        action_type: {
          type: Type.STRING,
          enum: ["CREATE_REMINDER", "CREATE_FOLLOW_UP"],
        },
        title: { type: Type.STRING },
        timeline_iso: { type: Type.STRING },
        priority: { type: Type.STRING, enum: ["HIGH", "MEDIUM", "LOW"] },
        rationale: { type: Type.STRING },
      },
      required: ["action_type", "title", "rationale"],
    },
  },
];

const ensureChatSession = async ({ userId, sessionId }) => {
  if (sessionId) {
    const existing = await prisma.chatSubReminderHistory.findFirst({
      where: { id: sessionId, deleted_at: null },
    });
    if (existing) return existing;
  }

  return prisma.chatSubReminderHistory.create({
    data: {
      title: "Asisten Pengingat & Tugas MeetUs",
      user_id: userId,
    },
  });
};

const processChatPrompt = async ({ userId, prompt, sessionId = null }) => {
  const cleanPrompt = String(prompt || "").trim();
  const session = await ensureChatSession({ userId, sessionId });

  await prisma.chatReminderHistoryDetail.create({
    data: {
      message: cleanPrompt.slice(0, 255),
      message_length: cleanPrompt.length,
      parent_chat_id: session.id,
      user_id: userId,
    },
  });

  const [followUps, reminders, recentDocs, pendingAgentRuns] = await Promise.all([
    prisma.followUp.findMany({
      where: { is_deleted: false, status: { not: "DONE" } },
      include: {
        assignee: { select: { username: true, full_name: true } },
        tasks: { where: { is_deleted: false } },
      },
      orderBy: [{ due_date: "asc" }, { created_at: "desc" }],
      take: 6,
    }),
    prisma.reminder.findMany({
      where: { is_deleted: false },
      orderBy: { timeline_activity: "asc" },
      take: 6,
    }),
    prisma.meetWise.findMany({
      where: { is_deleted: false },
      select: { id: true, name_document: true, created_at: true },
      orderBy: { created_at: "desc" },
      take: 4,
    }),
    prisma.agentRun.count({ where: { status: "PENDING_APPROVAL" } }),
  ]);

  let replyText = "";
  let pendingProposal = null;
  let modelUsed = "context-agent";

  const ai = getAiClient();
  const wantsAction =
    /(ingat|reminder|jadwal|schedule|buat follow|tambah tugas|tagih)/i.test(
      cleanPrompt,
    );

  if (ai) {
    try {
      const contextText = [
        `Follow-up aktif (${followUps.length}): ${followUps
          .map(
            (f) =>
              `[${f.priority}] ${f.title} - PIC: ${f.assignee?.full_name || f.assignee?.username || "Belum"} - Tenggat: ${f.due_date ? new Date(f.due_date).toLocaleDateString("id-ID") : "-"}`,
          )
          .join("; ")}`,
        `Reminder terdekat (${reminders.length}): ${reminders
          .map(
            (r) =>
              `${r.title} pada ${new Date(r.timeline_activity).toLocaleString("id-ID")}`,
          )
          .join("; ")}`,
        `Dokumen rapat terbaru: ${recentDocs.map((d) => d.name_document).join(", ") || "Belum ada"}`,
        `Antrean HITL menunggu persetujuan: ${pendingAgentRuns}`,
      ].join("\n");

      const modelCandidates = [
        ...new Set(
          [
            (process.env.GEMINI_MODEL || "").trim(),
            "gemini-3.1-flash-lite",
            "gemini-3.5-flash-lite",
          ].filter(Boolean),
        ),
      ];

      for (const model of modelCandidates) {
        try {
          const response = await ai.models.generateContent({
            model,
            contents: `Anda asisten tugas & pengingat MeetUs. Jawab singkat, ramah, langsung ke inti dalam Bahasa Indonesia memakai data workspace nyata berikut:\n${contextText}\n\nPertanyaan pengguna: "${cleanPrompt}"`,
            config: {
              tools: wantsAction
                ? [{ functionDeclarations: chatToolDeclarations }]
                : undefined,
              temperature: 0.3,
            },
          });

          modelUsed = model;
          const calls = response.functionCalls || [];
          if (calls.length > 0 && calls[0].name === "propose_chat_action") {
            const args = calls[0].args || {};
            pendingProposal = await createProposalFromChat({
              args,
              userId,
              meetingTitle: "Instruksi Chat Reminder",
            });
            replyText = `Saya menyiapkan usulan ${args.action_type === "CREATE_FOLLOW_UP" ? "Follow-up" : "Reminder"}: "${args.title}". Silakan konfirmasi untuk mengeksekusinya ke jadwal.`;
          } else {
            replyText = String(response.text || "").trim();
          }
          if (replyText) break;
        } catch (modelErr) {
          console.warn(`[ChatAgent] ${model} fallback:`, modelErr.message);
        }
      }
    } catch (err) {
      console.warn("[ChatAgent] Gemini fallback:", err.message);
    }
  }

  if (!replyText) {
    if (wantsAction) {
      const extractedTitle = cleanPrompt
        .replace(/^(tolong|mohon|coba)\s+/i, "")
        .replace(/^(ingatkan|jadwalkan|buatkan|buat)\s+/i, "")
        .slice(0, 120);
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
      tomorrow.setHours(10, 0, 0, 0);

      const isFollowUp = /follow|tugas|task/i.test(cleanPrompt);
      pendingProposal = await createProposalFromChat({
        args: {
          action_type: isFollowUp ? "CREATE_FOLLOW_UP" : "CREATE_REMINDER",
          title: extractedTitle || "Tindak lanjut instruksi chat",
          timeline_iso: tomorrow.toISOString(),
          priority: "MEDIUM",
          rationale: "Permintaan penjadwalan dari percakapan asisten reminder.",
        },
        userId,
        meetingTitle: "Instruksi Chat Reminder",
      });

      replyText = `Usulan ${isFollowUp ? "Follow-up" : "Reminder"} "${extractedTitle}" sudah disiapkan ke gerbang HITL. Klik Setujui & Jalankan untuk menyimpan ke workspace.`;
    } else if (followUps.length === 0 && reminders.length === 0) {
      replyText = `Saat ini belum ada follow-up aktif maupun pengingat mendatang di workspace. Anda bisa menjalankan Simulasi Rapat Instan di menu Meetings atau meminta saya menjadwalkan pengingat baru.`;
    } else {
      const topFollowUps = followUps
        .slice(0, 3)
        .map(
          (f) =>
            `• [${f.priority}] ${f.title} (${f.assignee?.full_name || f.assignee?.username || "PIC belum ada"})`,
        )
        .join("\n");
      const topReminders = reminders
        .slice(0, 2)
        .map(
          (r) =>
            `• ${r.title} (${new Date(r.timeline_activity).toLocaleString("id-ID")})`,
        )
        .join("\n");
      replyText = `Ringkasan workspace aktif:\nFollow-up prioritas:\n${topFollowUps || "• Tidak ada"}\n\nReminder terjadwal:\n${topReminders || "• Tidak ada"}\n\nAntrean persetujuan agen HITL: ${pendingAgentRuns} sesi.`;
    }
  }

  await prisma.chatReminderHistoryDetail.create({
    data: {
      message: replyText.slice(0, 255),
      message_length: replyText.length,
      parent_chat_id: session.id,
      user_id: userId,
    },
  });

  return {
    sessionId: session.id,
    reply: replyText,
    modelUsed,
    pendingProposal,
    contextSummary: {
      activeFollowUps: followUps.length,
      upcomingReminders: reminders.length,
      pendingAgentRuns,
    },
  };
};

async function createProposalFromChat({ args, userId, meetingTitle }) {
  const isFollowUp = args.action_type === "CREATE_FOLLOW_UP";
  const targetTime = args.timeline_iso ? new Date(args.timeline_iso) : new Date(Date.now() + 86400000);
  const validIso = !Number.isNaN(targetTime.getTime())
    ? targetTime.toISOString()
    : new Date(Date.now() + 86400000).toISOString();

  const run = await prisma.agentRun.create({
    data: {
      triggered_by_id: userId,
      meeting_title: meetingTitle,
      source_type: "CHAT",
      model_used: "chat-agent",
      reasoning_trace: [
        {
          step: 1,
          phase: "TOOL_CALL",
          title: "Deteksi Niat Aksi dari Chat",
          detail: args.rationale || "Memproses instruksi penjadwalan dari chat.",
          toolName: "propose_chat_action",
          timestamp: new Date().toISOString(),
        },
        {
          step: 2,
          phase: "HITL_HOLD",
          title: "Menunggu Konfirmasi Pengguna",
          detail: "Usulan ditahan sampai pengguna menekan Setujui & Jalankan.",
          timestamp: new Date().toISOString(),
        },
      ],
      status: "PENDING_APPROVAL",
      proposals: {
        create: [
          {
            action_type: isFollowUp ? "CREATE_FOLLOW_UP" : "SCHEDULE_REMINDER",
            tool_name: "propose_chat_action",
            payload: isFollowUp
              ? {
                  title: String(args.title || "Follow-up dari Chat").slice(0, 240),
                  meeting_title: meetingTitle,
                  priority: ["HIGH", "MEDIUM", "LOW"].includes(args.priority)
                    ? args.priority
                    : "MEDIUM",
                  due_date: validIso,
                  assignee_id: userId,
                  tasks: ["Tinjau instruksi dan selesaikan tindak lanjut"],
                }
              : {
                  title: String(args.title || "Reminder dari Chat").slice(0, 240),
                  timeline_activity: validIso,
                  type: "FOLLOW_UP",
                  user_id: userId,
                },
            confidence_score: 0.92,
            rationale: String(args.rationale || "Diusulkan dari percakapan chat reminder."),
            decision: "PENDING",
          },
        ],
      },
    },
    include: { proposals: true },
  });

  return run;
}

module.exports = { processChatPrompt };
