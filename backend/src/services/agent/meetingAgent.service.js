/** @format */

const { GoogleGenAI, Type } = require("@google/genai");
const { prisma } = require("../../config/database");
const { ValidationError } = require("../../utils/errors.util");

const DEMO_SCENARIOS = [
  {
    id: "umkm-launching",
    title: "Rapat Peluncuran Paket Kopi Nusantara Q1",
    category: "UMKM Digital",
    meetingDateHint: "Hari ini",
    transcript: `Project Manager Lead: Selamat pagi tim, kita sepakat hari ini mengunci paket bundling Kopi Nusantara Q1 untuk toko online dengan harga promo Rp89.000.
Raka Pratama: Dari sisi produk, stok kemasan 250 gram dan 500 gram sudah siap di gudang. Saya akan koordinasi cek QC batch pertama dan kirim sampel ke kreator paling lambat 3 hari lagi.
Nadia Putri: Aku siapkan halaman landing promo beserta banner katalog Shopee dan Tokopedia paling lambat 2 hari lagi, prioritas tinggi. Sub-tugasnya: motret 3 varian kemasan, upload deskripsi SEO, dan cek harga diskon.
Bima Santoso: Untuk notifikasi stok dan laporan penjualan harian ke Discord, aku selesaikan skrip sinkronisasi stok dan uji webhook pembayaran besok sore jam 16.00.
Project Manager Lead: Terkait pembagian komisi afiliasi 10 persen atau 12 persen untuk mitra luar daerah, kita belum sepakat karena masih menunggu hitungan margin akhir.`,
  },
  {
    id: "ambiguous-clarification",
    title: "Rapat Perencanaan Kampanye Ramadhan & Klarifikasi PIC",
    category: "Validasi HITL + Clarify",
    meetingDateHint: "Hari ini",
    transcript: `Project Manager Lead: Kita putuskan memakai tema desain kemasan Ramadhan berwarna hijau zaitun minimalis agar seragam di seluruh marketplace.
Nadia Putri: Saya bertanggung jawab membuat 4 aset banner utama kampanye Ramadhan dan jadwal unggah konten sebelum 2 hari lagi dengan prioritas tinggi.
Raka Pratama: Oh iya, nanti ada yang perlu mengurus draf kontrak kerja sama mikro-kreator dan revisi naskah iklan video, tapi jujur di rapat ini kita belum menentukan siapa PIC-nya maupun tenggat pastinya.
Bima Santoso: Terkait besaran voucher gratis ongkir apakah ditanggung penuh atau subsidi 50 persen, belum ada kata sepakat karena bagian keuangan belum mengirim data HPP terbaru.`,
  },
  {
    id: "startup-sprint",
    title: "Sprint Review Checkout & Webhook Pembayaran",
    category: "Startup Produk",
    meetingDateHint: "Hari ini",
    transcript: `Project Manager Lead: Tim sepakat menjadikan stabilitas endpoint webhook pembayaran sebagai fokus utama sprint minggu ini sebelum rilis publik.
Bima Santoso: Aku ambil perbaikan idempotency key di webhook pembayaran beserta unit test simulasi retry, target selesai besok pukul 15.00 dengan prioritas tinggi.
Nadia Putri: Di frontend checkout, aku tambahkan indikator status verifikasi pembayaran real-time dan penanganan timeout dalam 2 hari lagi.
Raka Pratama: Saya siapkan 10 skenario UAT transaksi bersama tim QA dan catat rilis staging sebelum 3 hari lagi.`,
  },
];

const AGENT_MODELS = [
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
];

let aiClient = null;

const getAiClient = () => {
  if (!process.env.GEMINI_API_KEY) return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return aiClient;
};

const getModelCandidates = () => {
  const configured = (process.env.GEMINI_MODEL || "").trim();
  return [...new Set([configured, ...AGENT_MODELS].filter(Boolean))];
};

const getDemoScenarios = () => DEMO_SCENARIOS;

const matchWorkspaceMember = (members, queryName) => {
  const raw = String(queryName || "").trim();
  if (!raw || /belum|tidak disebut|unknown|n\/a|siapa/i.test(raw)) {
    return {
      matched: null,
      confidence_score: 0.3,
      match_reason: "Penanggung jawab tidak disebut jelas dalam transkrip rapat.",
    };
  }

  const normalized = raw.toLowerCase();
  const tokens = normalized.split(/\s+/).filter((t) => t.length >= 2);
  let bestUser = null;
  let bestScore = 0;
  let bestReason = "";

  for (const user of members) {
    const fields = [
      { key: "discord_id", val: user.discord_id, weight: 0.99 },
      { key: "full_name", val: user.full_name, weight: 0.96 },
      { key: "nickname", val: user.nickname, weight: 0.92 },
      { key: "username", val: user.username, weight: 0.9 },
      { key: "email", val: user.email?.split("@")[0], weight: 0.85 },
    ];

    for (const field of fields) {
      if (!field.val) continue;
      const target = String(field.val).toLowerCase();
      if (target === normalized) {
        if (field.weight > bestScore) {
          bestScore = field.weight;
          bestUser = user;
          bestReason = `Cocok persis pada ${field.key}: ${field.val}`;
        }
      } else if (target.includes(normalized) || normalized.includes(target)) {
        const score = Number((field.weight - 0.08).toFixed(2));
        if (score > bestScore) {
          bestScore = score;
          bestUser = user;
          bestReason = `Cocok sebagian pada ${field.key}: ${field.val}`;
        }
      } else if (tokens.some((tok) => target.includes(tok))) {
        const score = Number((field.weight - 0.16).toFixed(2));
        if (score > bestScore) {
          bestScore = score;
          bestUser = user;
          bestReason = `Cocok kata kunci nama pada ${field.key}: ${field.val}`;
        }
      }
    }
  }

  if (!bestUser) {
    return {
      matched: null,
      confidence_score: 0.35,
      match_reason: `Nama "${raw}" belum cocok dengan anggota workspace; perlu klarifikasi PIC.`,
    };
  }

  return {
    matched: {
      id: bestUser.id,
      username: bestUser.username,
      full_name: bestUser.full_name,
      nickname: bestUser.nickname,
      discord_id: bestUser.discord_id,
    },
    confidence_score: bestScore,
    match_reason: bestReason,
  };
};

const resolveDueDateStrict = (hint) => {
  const text = String(hint || "").trim().toLowerCase();
  if (
    !text ||
    text === "-" ||
    /(belum|tidak|nanti|ambig|unknown|tba|tbd|kosong)/i.test(text)
  ) {
    return null;
  }

  const parsedDirect = new Date(hint);
  if (!Number.isNaN(parsedDirect.getTime()) && /\d{4}-\d{2}-\d{2}/.test(text)) {
    return parsedDirect.toISOString();
  }

  const now = new Date();
  const daysMatch = text.match(/(\d+)\s*hari/);
  if (daysMatch) {
    const days = Math.min(30, Math.max(1, Number(daysMatch[1])));
    const target = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
    target.setHours(17, 0, 0, 0);
    return target.toISOString();
  }

  if (text.includes("besok")) {
    const target = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    target.setHours(16, 0, 0, 0);
    return target.toISOString();
  }

  if (text.includes("lusa")) {
    const target = new Date(now.getTime() + 48 * 60 * 60 * 1000);
    target.setHours(17, 0, 0, 0);
    return target.toISOString();
  }

  return null;
};

const normalizePriority = (value) => {
  const up = String(value || "MEDIUM").toUpperCase();
  return ["HIGH", "MEDIUM", "LOW"].includes(up) ? up : "MEDIUM";
};

const validateActionCompleteness = ({ assigneeId, dueDateIso }) => {
  const missing = [];
  if (!assigneeId) missing.push("Penanggung jawab belum diputuskan");
  if (!dueDateIso) missing.push("Tenggat waktu belum disebutkan");
  return {
    needsClarification: missing.length > 0,
    clarificationNote: missing.length > 0 ? `${missing.join(" dan ")}. Mohon lengkapi sebelum eksekusi.` : null,
  };
};

const agentFunctionDeclarations = [
  {
    name: "lookup_workspace_members",
    description:
      "Mencari anggota aktif workspace di database berdasarkan nama, nickname, atau username dari transkrip rapat.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        names: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: ["names"],
    },
  },
  {
    name: "propose_decision",
    description:
      "Menyimpan keputusan final yang benar-benar disepakati dalam rapat beserta bukti kutipan percakapan.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        summary: { type: Type.STRING },
        transcript_quote: {
          type: Type.STRING,
          description: "Kutipan kalimat langsung dari transkrip yang menjadi bukti kesepakatan.",
        },
        speaker_name: { type: Type.STRING },
        confidence_score: { type: Type.NUMBER },
      },
      required: ["title", "summary", "transcript_quote"],
    },
  },
  {
    name: "propose_unresolved_issue",
    description:
      "Menyimpan topik, pertanyaan, atau hal yang belum mencapai kesepakatan rapat agar tidak diperlakukan sebagai keputusan final.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        topic: { type: Type.STRING },
        question: { type: Type.STRING },
        transcript_quote: { type: Type.STRING },
        speaker_name: { type: Type.STRING },
      },
      required: ["topic", "question", "transcript_quote"],
    },
  },
  {
    name: "propose_follow_up_and_tasks",
    description:
      "Mengusulkan satu item FollowUp dan sub-task. Jika PIC atau tenggat tidak disebut jelas di transkrip, kosongkan nilainya dan jangan menebak.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        meeting_title: { type: Type.STRING },
        description: { type: Type.STRING },
        priority: { type: Type.STRING, enum: ["HIGH", "MEDIUM", "LOW"] },
        due_date_iso: {
          type: Type.STRING,
          description: "Tanggal tenggat eksplisit dari transkrip atau kosong jika tidak disebutkan.",
        },
        assignee_id: {
          type: Type.STRING,
          description: "ID user hasil lookup_workspace_members, atau kosong jika PIC belum jelas.",
        },
        assignee_label: { type: Type.STRING },
        subtasks: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        depends_on_title: { type: Type.STRING },
        transcript_quote: {
          type: Type.STRING,
          description: "Kutipan persis kalimat dari transkrip rapat sebagai bukti tugas.",
        },
        confidence_score: { type: Type.NUMBER },
        rationale: { type: Type.STRING },
      },
      required: ["title", "priority", "subtasks", "transcript_quote", "rationale"],
    },
  },
  {
    name: "propose_reminder_schedule",
    description:
      "Mengusulkan jadwal pengingat otomatis sebelum tenggat yang jelas waktunya.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        timeline_iso: { type: Type.STRING },
        reminder_type: {
          type: Type.STRING,
          enum: ["KICK_OFF", "DEADLINE", "FOLLOW_UP", "CUSTOM"],
        },
        user_id: { type: Type.STRING },
        user_label: { type: Type.STRING },
        transcript_quote: { type: Type.STRING },
        confidence_score: { type: Type.NUMBER },
        rationale: { type: Type.STRING },
      },
      required: ["title", "timeline_iso", "reminder_type", "rationale"],
    },
  },
  {
    name: "draft_discord_briefing",
    description:
      "Menyiapkan draf pesan briefing koordinasi tim ke channel Discord.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        message: { type: Type.STRING },
        rationale: { type: Type.STRING },
      },
      required: ["title", "message", "rationale"],
    },
  },
];

const runGeminiToolLoop = async ({
  meetingTitle,
  transcriptText,
  members,
  fallbackUserId,
}) => {
  const ai = getAiClient();
  if (!ai) {
    throw new Error("GEMINI_API_KEY tidak tersedia");
  }

  const nowIso = new Date().toISOString();
  const memberDirectory = members
    .map(
      (m) =>
        `- id: ${m.id} | username: ${m.username} | full_name: ${m.full_name || "-"} | nickname: ${m.nickname || "-"} | role: ${m.role?.name || "-"}`,
    )
    .join("\n");

  const systemPrompt = `Anda adalah Sistem MeetUs Decision & Action Management.
Waktu saat ini: ${nowIso}.
Judul rapat: "${meetingTitle}".

Daftar anggota workspace aktif:
${memberDirectory}

Aturan Wajib:
1. Panggil lookup_workspace_members untuk mencocokkan nama anggota di transkrip dengan database.
2. Pisahkan hasil ekstraksi menjadi 3 jenis secara jujur sesuai transkrip:
   - Panggil propose_decision untuk setiap keputusan yang jelas disepakati beserta kutipan langsung transcript_quote.
   - Panggil propose_unresolved_issue untuk setiap topik yang belum mencapai kesepakatan beserta transcript_quote.
   - Panggil propose_follow_up_and_tasks untuk setiap tugas/tindak lanjut lengkap dengan sub-task dan kutipan langsung transcript_quote.
3. JANGAN MENEBAK informasi yang tidak ada: jika PIC atau tenggat tugas tidak disebutkan jelas di transkrip, biarkan assignee_id/assignee_label atau due_date_iso kosong agar Context Validator menandainya untuk klarifikasi manusia.
4. Panggil propose_reminder_schedule hanya untuk pengingat yang tenggat dan PIC-nya sudah jelas.
5. Panggil draft_discord_briefing satu kali di akhir.`;

  const models = getModelCandidates();
  const errors = [];

  for (const model of models) {
    const proposalsDraft = [];
    const decisionsDraft = [];
    const issuesDraft = [];
    const reasoningTrace = [
      {
        step: 1,
        phase: "CONTEXT_SCAN",
        title: "Meeting Analyzer & Pemindaian Konteks",
        detail: `Memuat ${members.length} anggota workspace aktif untuk validasi bukti, PIC, keputusan, dan isu terbuka.`,
        timestamp: new Date().toISOString(),
      },
    ];

    try {
      const contents = [
        {
          role: "user",
          parts: [
            {
              text: `${systemPrompt}\n\nTranskrip Rapat:\n"""\n${transcriptText.slice(0, 12000)}\n"""`,
            },
          ],
        },
      ];

      let stepCounter = 2;
      let finalAnswer = "";

      for (let turn = 0; turn < 7; turn += 1) {
        const response = await ai.models.generateContent({
          model,
          contents,
          config: {
            tools: [{ functionDeclarations: agentFunctionDeclarations }],
            temperature: 0.15,
          },
        });

        const candidateContent = response.candidates?.[0]?.content;
        const functionCalls = response.functionCalls || [];

        if (candidateContent) {
          contents.push(candidateContent);
        }

        if (functionCalls.length === 0) {
          finalAnswer = String(response.text || "").trim();
          break;
        }

        const functionResponsesParts = [];

        for (const call of functionCalls) {
          const args = call.args || {};
          let toolResult = {};

          if (call.name === "lookup_workspace_members") {
            const names = Array.isArray(args.names) ? args.names : [];
            const matches = names.map((name) => ({
              query: name,
              ...matchWorkspaceMember(members, name),
            }));
            toolResult = { matches };
          } else if (call.name === "propose_decision") {
            decisionsDraft.push({
              title: String(args.title || "Keputusan Rapat").slice(0, 240),
              summary: String(args.summary || ""),
              transcript_quote: String(args.transcript_quote || ""),
              speaker_name: args.speaker_name ? String(args.speaker_name).slice(0, 120) : null,
              confidence_score: Math.min(0.99, Math.max(0.5, Number(args.confidence_score) || 0.9)),
            });
            toolResult = { recorded_decision: true };
          } else if (call.name === "propose_unresolved_issue") {
            issuesDraft.push({
              topic: String(args.topic || "Isu Terbuka").slice(0, 240),
              question: String(args.question || ""),
              transcript_quote: String(args.transcript_quote || ""),
              speaker_name: args.speaker_name ? String(args.speaker_name).slice(0, 120) : null,
            });
            toolResult = { recorded_unresolved_issue: true };
          } else if (call.name === "propose_follow_up_and_tasks") {
            const validAssignee =
              members.find((m) => m.id === args.assignee_id) ||
              matchWorkspaceMember(members, args.assignee_label).matched;
            const dueIso = resolveDueDateStrict(args.due_date_iso);
            const subtasks = (Array.isArray(args.subtasks) ? args.subtasks : [])
              .map((s) => String(s || "").trim())
              .filter(Boolean)
              .slice(0, 6);

            const validation = validateActionCompleteness({
              assigneeId: validAssignee?.id || null,
              dueDateIso: dueIso,
            });

            const proposalPayload = {
              title: String(args.title || "Tindak lanjut rapat").slice(0, 240),
              meeting_title: String(args.meeting_title || meetingTitle).slice(0, 240),
              description: String(args.description || args.rationale || "").slice(0, 2000),
              priority: normalizePriority(args.priority),
              due_date: dueIso,
              assignee_id: validAssignee ? validAssignee.id : null,
              assignee_name: validAssignee
                ? validAssignee.full_name || validAssignee.username
                : "Perlu Klarifikasi",
              depends_on_title: args.depends_on_title ? String(args.depends_on_title).slice(0, 240) : null,
              tasks: subtasks.length > 0 ? subtasks : ["Lengkapi detail langkah kerja setelah validasi"],
            };

            proposalsDraft.push({
              action_type: "CREATE_FOLLOW_UP",
              tool_name: call.name,
              original_payload: proposalPayload,
              payload: proposalPayload,
              transcript_quote: String(args.transcript_quote || ""),
              clarification_note: validation.clarificationNote,
              decision: validation.needsClarification ? "NEEDS_CLARIFICATION" : "PENDING",
              confidence_score: validation.needsClarification
                ? 0.45
                : Math.min(0.99, Math.max(0.55, Number(args.confidence_score) || 0.9)),
              rationale: String(args.rationale || "Diekstrak dari percakapan rapat."),
            });
            toolResult = {
              queued: true,
              needs_clarification: validation.needsClarification,
              clarification_note: validation.clarificationNote,
            };
          } else if (call.name === "propose_reminder_schedule") {
            const targetUser =
              members.find((m) => m.id === args.user_id) ||
              matchWorkspaceMember(members, args.user_label).matched;
            let reminderDate = resolveDueDateStrict(args.timeline_iso);
            const validation = validateActionCompleteness({
              assigneeId: targetUser?.id || null,
              dueDateIso: reminderDate,
            });

            let shifted = false;
            if (reminderDate && targetUser) {
              const dateObj = new Date(reminderDate);
              const collision = await prisma.reminder.findFirst({
                where: {
                  is_deleted: false,
                  user_id: targetUser.id,
                  timeline_activity: {
                    gte: new Date(dateObj.getTime() - 10 * 60 * 1000),
                    lte: new Date(dateObj.getTime() + 10 * 60 * 1000),
                  },
                },
                select: { id: true },
              });
              if (collision) {
                dateObj.setMinutes(dateObj.getMinutes() + 30);
                reminderDate = dateObj.toISOString();
                shifted = true;
              }
            }

            const reminderPayload = {
              title: String(args.title || `Reminder: ${meetingTitle}`).slice(0, 240),
              timeline_activity: reminderDate,
              type: ["KICK_OFF", "DEADLINE", "FOLLOW_UP", "CUSTOM"].includes(args.reminder_type)
                ? args.reminder_type
                : "FOLLOW_UP",
              user_id: targetUser?.id || null,
              user_name: targetUser
                ? targetUser.full_name || targetUser.username
                : "Perlu Klarifikasi",
              collision_shifted: shifted,
            };

            proposalsDraft.push({
              action_type: "SCHEDULE_REMINDER",
              tool_name: call.name,
              original_payload: reminderPayload,
              payload: reminderPayload,
              transcript_quote: args.transcript_quote ? String(args.transcript_quote) : null,
              clarification_note: validation.clarificationNote,
              decision: validation.needsClarification ? "NEEDS_CLARIFICATION" : "PENDING",
              confidence_score: validation.needsClarification
                ? 0.45
                : Math.min(0.98, Math.max(0.6, Number(args.confidence_score) || 0.88)),
              rationale: String(args.rationale || "Pengingat otomatis sebelum tenggat."),
            });
            toolResult = {
              queued: true,
              needs_clarification: validation.needsClarification,
              collision_shifted: shifted,
            };
          } else if (call.name === "draft_discord_briefing") {
            const discordPayload = {
              title: String(args.title || `Ringkasan Rapat: ${meetingTitle}`).slice(0, 240),
              message: String(args.message || "").slice(0, 1500),
              channel: "Discord Workspace",
            };
            proposalsDraft.push({
              action_type: "SEND_DISCORD_MESSAGE",
              tool_name: call.name,
              original_payload: discordPayload,
              payload: discordPayload,
              transcript_quote: null,
              clarification_note: null,
              decision: "PENDING",
              confidence_score: 0.9,
              rationale: String(args.rationale || "Menyelaraskan tindak lanjut tim di Discord."),
            });
            toolResult = { queued: true };
          } else {
            toolResult = { error: `Unknown tool: ${call.name}` };
          }

          reasoningTrace.push({
            step: stepCounter++,
            phase: call.name.includes("propose_") ? "DECOMPOSITION" : "TOOL_CALL",
            title: `Komponen ${call.name}`,
            detail:
              args.rationale ||
              args.summary ||
              args.question ||
              `Menjalankan ${call.name} terstruktur.`,
            toolName: call.name,
            toolInput: args,
            toolOutput: toolResult,
            timestamp: new Date().toISOString(),
          });

          functionResponsesParts.push({
            functionResponse: {
              name: call.name,
              response: { output: toolResult },
            },
          });
        }

        contents.push({
          role: "user",
          parts: functionResponsesParts,
        });
      }

      if (proposalsDraft.length > 0 || decisionsDraft.length > 0 || issuesDraft.length > 0) {
        reasoningTrace.push({
          step: stepCounter,
          phase: "HITL_HOLD",
          title: "Gerbang Kendali Manusia",
          detail:
            finalAnswer ||
            `Menahan ${decisionsDraft.length} keputusan, ${issuesDraft.length} isu terbuka, dan ${proposalsDraft.length} usulan aksi agar divalidasi manusia.`,
          timestamp: new Date().toISOString(),
        });

        return {
          modelUsed: model,
          reasoningTrace,
          decisionsDraft,
          issuesDraft,
          proposalsDraft,
        };
      }

      errors.push(`${model}: Tidak menghasilkan ekstraksi terstruktur`);
    } catch (error) {
      errors.push(`${model}: ${error.message}`);
    }
  }

  throw new Error(errors.join(" | "));
};

const runDeterministicAgentFallback = async ({
  meetingTitle,
  transcriptText,
  members,
  fallbackReason,
}) => {
  const reasoningTrace = [
    {
      step: 1,
      phase: "CONTEXT_SCAN",
      title: "Meeting Analyzer & Validasi Konteks",
      detail: `Memuat ${members.length} anggota workspace. Mode cadangan aktif: ${fallbackReason}`,
      timestamp: new Date().toISOString(),
    },
  ];

  const decisionsDraft = [];
  const issuesDraft = [];
  const proposalsDraft = [];

  const lines = String(transcriptText || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (const line of lines) {
    const colonIdx = line.indexOf(":");
    const speaker = colonIdx > 0 ? line.slice(0, colonIdx).trim() : "Pembicara";
    const body = colonIdx > 0 ? line.slice(colonIdx + 1).trim() : line;

    if (/(sepakat|putuskan|mengunci|disepakati)/i.test(body) && !/belum sepakat|belum ada/i.test(body)) {
      decisionsDraft.push({
        title: body.split(",")[0].slice(0, 120),
        summary: body,
        transcript_quote: line,
        speaker_name: speaker,
        confidence_score: 0.9,
      });
      continue;
    }

    if (/(belum sepakat|belum ada kata sepakat|menunggu|apakah|belum diputuskan)/i.test(body) && !/perlu mengurus/i.test(body)) {
      issuesDraft.push({
        topic: body.split(",")[0].slice(0, 120),
        question: body,
        transcript_quote: line,
        speaker_name: speaker,
      });
      continue;
    }

    if (/(selesaikan|siapkan|tambahkan|koordinasi|kirim|buat|uji|perbaiki|upload|mengurus)/i.test(body)) {
      const ambiguousFlag = /(belum menentukan siapa|belum diputuskan|belum ada)/i.test(body);
      const match = ambiguousFlag
        ? { matched: null, confidence_score: 0.3, match_reason: "PIC belum ditentukan di rapat." }
        : matchWorkspaceMember(members, speaker);
      const deadlineMatch = body.match(/(\d+\s*hari|besok|lusa)/i);
      const dueIso = ambiguousFlag ? null : resolveDueDateStrict(deadlineMatch ? deadlineMatch[1] : null);
      const validation = validateActionCompleteness({
        assigneeId: match.matched?.id || null,
        dueDateIso: dueIso,
      });

      const payload = {
        title: body.split(",")[0].replace(/^(Aku|Saya|Oh iya,)\s*/i, "").slice(0, 140),
        meeting_title: meetingTitle,
        description: body,
        priority: /(prioritas tinggi|segera|besok)/i.test(body) ? "HIGH" : "MEDIUM",
        due_date: dueIso,
        assignee_id: match.matched?.id || null,
        assignee_name: match.matched
          ? match.matched.full_name || match.matched.username
          : "Perlu Klarifikasi",
        depends_on_title: null,
        tasks: [body.slice(0, 120)],
      };

      proposalsDraft.push({
        action_type: "CREATE_FOLLOW_UP",
        tool_name: "propose_follow_up_and_tasks",
        original_payload: payload,
        payload,
        transcript_quote: line,
        clarification_note: validation.clarificationNote,
        decision: validation.needsClarification ? "NEEDS_CLARIFICATION" : "PENDING",
        confidence_score: match.confidence_score,
        rationale: match.match_reason,
      });

      if (!validation.needsClarification && dueIso && match.matched) {
        const reminderPayload = {
          title: `Pengingat: ${payload.title}`,
          timeline_activity: new Date(new Date(dueIso).getTime() - 4 * 60 * 60 * 1000).toISOString(),
          type: "DEADLINE",
          user_id: match.matched.id,
          user_name: match.matched.full_name || match.matched.username,
          collision_shifted: false,
        };
        proposalsDraft.push({
          action_type: "SCHEDULE_REMINDER",
          tool_name: "propose_reminder_schedule",
          original_payload: reminderPayload,
          payload: reminderPayload,
          transcript_quote: line,
          clarification_note: null,
          decision: "PENDING",
          confidence_score: 0.86,
          rationale: "Pengingat otomatis sebelum tenggat.",
        });
      }
    }
  }

  reasoningTrace.push({
    step: 2,
    phase: "HITL_HOLD",
    title: "Ditahan di Gerbang HITL",
    detail: `Menyusun ${decisionsDraft.length} keputusan, ${issuesDraft.length} isu terbuka, dan ${proposalsDraft.length} usulan aksi.`,
    timestamp: new Date().toISOString(),
  });

  return {
    modelUsed: "rule-agent-fallback",
    reasoningTrace,
    decisionsDraft,
    issuesDraft,
    proposalsDraft,
  };
};

const runPostMeetingAgent = async ({
  meetwiseId = null,
  meetingTitle,
  transcriptText,
  summaryData = null,
  triggeredById,
  sourceType = "MEETING",
}) => {
  if (!transcriptText || !String(transcriptText).trim()) {
    throw new ValidationError("Transkrip rapat wajib diisi untuk menjalankan agen.");
  }

  const members = await prisma.user.findMany({
    where: { deleted_at: null, status: "ACTIVE" },
    select: {
      id: true,
      username: true,
      full_name: true,
      nickname: true,
      discord_id: true,
      email: true,
      role: { select: { code: true, name: true } },
    },
    orderBy: { created_at: "asc" },
  });

  const cleanTitle = String(meetingTitle || summaryData?.title || "Rapat Koordinasi Tim").trim();

  let agentOutput;
  try {
    agentOutput = await runGeminiToolLoop({
      meetingTitle: cleanTitle,
      transcriptText: String(transcriptText).trim(),
      members,
      fallbackUserId: triggeredById,
    });
  } catch (err) {
    console.warn("[MeetingAgent] Gemini fallback triggered:", err.message);
    agentOutput = await runDeterministicAgentFallback({
      meetingTitle: cleanTitle,
      transcriptText: String(transcriptText).trim(),
      members,
      fallbackReason: err.message,
    });
  }

  const createdRun = await prisma.agentRun.create({
    data: {
      meetwise_id: meetwiseId,
      triggered_by_id: triggeredById,
      meeting_title: cleanTitle.slice(0, 255),
      source_type: sourceType,
      model_used: agentOutput.modelUsed,
      reasoning_trace: agentOutput.reasoningTrace,
      status: "PENDING_APPROVAL",
      decisions: {
        create: (agentOutput.decisionsDraft || []).map((d) => ({
          title: d.title,
          summary: d.summary,
          transcript_quote: d.transcript_quote || null,
          speaker_name: d.speaker_name || null,
          confidence_score: d.confidence_score || 0.85,
          decision: "PENDING",
        })),
      },
      issues: {
        create: (agentOutput.issuesDraft || []).map((iss) => ({
          topic: iss.topic,
          question: iss.question,
          transcript_quote: iss.transcript_quote || null,
          speaker_name: iss.speaker_name || null,
        })),
      },
      proposals: {
        create: (agentOutput.proposalsDraft || []).map((proposal) => ({
          action_type: proposal.action_type,
          tool_name: proposal.tool_name,
          original_payload: proposal.original_payload || proposal.payload,
          payload: proposal.payload,
          transcript_quote: proposal.transcript_quote || null,
          clarification_note: proposal.clarification_note || null,
          confidence_score: proposal.confidence_score,
          rationale: proposal.rationale,
          decision: proposal.decision || "PENDING",
        })),
      },
    },
    include: {
      triggered_by: {
        select: { id: true, username: true, full_name: true, email: true },
      },
      meetwise: {
        select: { id: true, name_document: true },
      },
      decisions: { orderBy: { created_at: "asc" } },
      issues: { orderBy: { created_at: "asc" } },
      proposals: { orderBy: { created_at: "asc" } },
    },
  });

  return createdRun;
};

const runScenarioSimulation = async ({ scenarioId, customTranscript, meetingTitle, triggeredById }) => {
  const scenario = DEMO_SCENARIOS.find((s) => s.id === scenarioId);
  const effectiveTitle = meetingTitle?.trim() || scenario?.title || "Simulasi Rapat Tim";
  const effectiveTranscript = customTranscript?.trim() || scenario?.transcript;

  if (!effectiveTranscript) {
    throw new ValidationError("Pilih skenario demo atau masukkan transkrip rapat.");
  }

  const docSummaryJson = JSON.stringify({
    title: effectiveTitle,
    summary: `Analisis agenik MeetUs untuk sesi "${effectiveTitle}". Keputusan, isu terbuka, dan action item dengan bukti transkrip siap ditinjau manusia.`,
    keyPoints: [
      {
        topic: "Konteks Rapat",
        description: scenario ? `Skenario ${scenario.category}` : "Simulasi transkrip langsung",
      },
    ],
    actionItems: [],
  });

  const meetwise = await prisma.meetWise.create({
    data: {
      name_document: effectiveTitle.slice(0, 255),
      author_id: triggeredById,
      text: `${docSummaryJson}\n\nTranskrip lengkap:\n${effectiveTranscript}`,
      document_histories: {
        create: {
          text: `${docSummaryJson}\n\nTranskrip lengkap:\n${effectiveTranscript}`,
        },
      },
    },
  });

  const agentRun = await runPostMeetingAgent({
    meetwiseId: meetwise.id,
    meetingTitle: effectiveTitle,
    transcriptText: effectiveTranscript,
    triggeredById,
    sourceType: "SIMULATION",
  });

  return {
    meetwise,
    agentRun,
  };
};

module.exports = {
  getDemoScenarios,
  runPostMeetingAgent,
  runScenarioSimulation,
};
