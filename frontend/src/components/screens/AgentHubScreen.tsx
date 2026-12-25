import React from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  HelpCircle,
  MessageSquarePlus,
  PanelLeft,
  PanelRight,
  Play,
  Send,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type { UserRole } from "@/types";
import { canManageWorkspace } from "@/lib/permissions";
import {
  agentApi,
  chatsApi,
  usersApi,
  type AgentActionProposalDto,
  type AgentRunDto,
  type DemoScenarioDto,
  type MeetingDecisionDto,
  type ProposalDecisionDto,
  type ProposalDecisionInput,
  type UnresolvedIssueDto,
  type UserDto,
} from "@/services/api";
import { HitlArtifactPanel } from "./agent/HitlArtifactPanel";
import {
  RUN_STATUS_STYLE,
  RUN_STATUS_TEXT,
  renderInlineMarkdown,
  type ProposalDraftState,
} from "./agent/agentConstants";

interface AgentHubScreenProps {
  currentRole: UserRole;
  initialRunId?: string | null;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  onAgentStateChange: () => void;
}

interface ThreadMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: string;
  modelUsed?: string;
  pendingRun?: AgentRunDto | null;
}

type ComposerMode = "chat" | "transcript";

export const AgentHubScreen: React.FC<AgentHubScreenProps> = ({
  currentRole,
  initialRunId,
  searchQuery,
  onAgentStateChange,
}) => {
  const canApprove = canManageWorkspace(currentRole);

  const [scenarios, setScenarios] = React.useState<DemoScenarioDto[]>([]);
  const [runs, setRuns] = React.useState<AgentRunDto[]>([]);
  const [selectedRunId, setSelectedRunId] = React.useState<string | null>(
    initialRunId || null,
  );
  const [isNewChat, setIsNewChat] = React.useState(false);
  const [users, setUsers] = React.useState<UserDto[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [statusFilter, setStatusFilter] = React.useState<
    "ALL" | "PENDING_APPROVAL" | "EXECUTED"
  >("ALL");

  const [showSidebar, setShowSidebar] = React.useState(true);
  const [showArtifact, setShowArtifact] = React.useState(true);
  const [showTraceDetail, setShowTraceDetail] = React.useState(false);

  const [composerMode, setComposerMode] = React.useState<ComposerMode>("chat");
  const [chatInput, setChatInput] = React.useState("");
  const [chatSessionId, setChatSessionId] = React.useState<string | null>(null);
  const [threadMap, setThreadMap] = React.useState<
    Record<string, ThreadMessage[]>
  >({});
  const [isChatSending, setIsChatSending] = React.useState(false);
  const [lastChatModel, setLastChatModel] = React.useState<string | null>(null);

  const [customTitle, setCustomTitle] = React.useState("");
  const [customTranscript, setCustomTranscript] = React.useState("");
  const [isSimulating, setIsSimulating] = React.useState(false);

  const [drafts, setDrafts] = React.useState<Record<string, ProposalDraftState>>(
    {},
  );
  const [decisionComments, setDecisionComments] = React.useState<
    Record<string, string>
  >({});
  const [issueNotes, setIssueNotes] = React.useState<Record<string, string>>(
    {},
  );
  const [isExecuting, setIsExecuting] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const messagesEndRef = React.useRef<HTMLDivElement | null>(null);
  const initialRunIdRef = React.useRef(initialRunId);

  const loadData = React.useCallback(
    async (preferRunId?: string | null) => {
      try {
        setIsLoading(true);
        const [scenariosRes, runsRes, usersRes] = await Promise.all([
          agentApi.getScenarios(),
          agentApi.getRuns({ limit: 30 }),
          usersApi.getUsers({ page: 1, limit: 100 }),
        ]);
        if (scenariosRes.success && Array.isArray(scenariosRes.data)) {
          setScenarios(scenariosRes.data);
        }
        if (usersRes.success && Array.isArray(usersRes.data)) {
          setUsers(usersRes.data);
        }
        if (runsRes.success && Array.isArray(runsRes.data)) {
          setRuns(runsRes.data);
          if (preferRunId) {
            setSelectedRunId(preferRunId);
            setIsNewChat(false);
          } else if (!isNewChat) {
            const targetId =
              selectedRunId ||
              runsRes.data.find((r) => r.status === "PENDING_APPROVAL")?.id ||
              runsRes.data[0]?.id ||
              null;
            setSelectedRunId(targetId);
          }
        }
        setErrorMsg(null);
      } catch (err: any) {
        setErrorMsg(err?.message || "Gagal memuat data agen AI.");
      } finally {
        setIsLoading(false);
      }
    },
    [isNewChat, selectedRunId],
  );

  React.useEffect(() => {
    void loadData(initialRunIdRef.current || null);
  }, []);

  const filteredRuns = runs.filter((run) => {
    const matchesStatus =
      statusFilter === "ALL"
        ? true
        : statusFilter === "PENDING_APPROVAL"
          ? run.status === "PENDING_APPROVAL"
          : run.status !== "PENDING_APPROVAL";
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      run.meeting_title.toLowerCase().includes(q) ||
      run.model_used.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const selectedRun = isNewChat
    ? null
    : runs.find((r) => r.id === selectedRunId) || filteredRuns[0] || null;

  const threadKey = selectedRun ? selectedRun.id : "new-chat";
  const currentThread = threadMap[threadKey] || [];

  React.useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [threadKey, currentThread.length, isChatSending, isSimulating]);

  React.useEffect(() => {
    if (!selectedRun) return;
    const nextDrafts: Record<string, ProposalDraftState> = {};
    for (const p of selectedRun.proposals) {
      nextDrafts[p.id] = {
        decision: p.decision === "PENDING" ? "APPROVED" : p.decision,
        payload: { ...p.payload },
        review_comment: p.review_comment || "",
        clarification_note: p.clarification_note || "",
      };
    }
    setDrafts(nextDrafts);

    const nextDecComments: Record<string, string> = {};
    for (const d of selectedRun.decisions || []) {
      nextDecComments[d.id] = d.review_comment || "";
    }
    setDecisionComments(nextDecComments);

    const nextIssueNotes: Record<string, string> = {};
    for (const iss of selectedRun.issues || []) {
      nextIssueNotes[iss.id] = iss.resolution_note || "";
    }
    setIssueNotes(nextIssueNotes);
  }, [selectedRun]);

  const appendMessage = (key: string, msg: ThreadMessage) => {
    setThreadMap((prev) => ({
      ...prev,
      [key]: [...(prev[key] || []), msg],
    }));
  };

  const handleStartNewChat = () => {
    setIsNewChat(true);
    setSelectedRunId(null);
    setComposerMode("chat");
    setErrorMsg(null);
    setNotice(null);
  };

  const handleSelectRun = (runId: string) => {
    setIsNewChat(false);
    setSelectedRunId(runId);
    setShowArtifact(true);
    setShowTraceDetail(false);
    setErrorMsg(null);
    setNotice(null);
  };

  const runSimulation = async (payload: {
    scenarioId?: string;
    meetingTitle?: string;
    customTranscript?: string;
  }) => {
    setErrorMsg(null);
    setNotice(null);
    setIsSimulating(true);
    try {
      const res = await agentApi.simulateMeeting(payload);
      if (!res.success || !res.data?.agentRun) {
        throw new Error(res.message || "Simulasi agen gagal.");
      }

      const createdRun = res.data.agentRun;
      setCustomTitle("");
      setCustomTranscript("");
      setComposerMode("chat");
      setIsNewChat(false);
      setShowArtifact(true);
      await loadData(createdRun.id);
      onAgentStateChange();
    } catch (err: any) {
      setErrorMsg(
        err?.userMessage || err?.message || "Gagal menjalankan analisis rapat.",
      );
    } finally {
      setIsSimulating(false);
    }
  };

  const handleSendChat = async (overridePrompt?: string) => {
    const promptText = (overridePrompt ?? chatInput).trim();
    if (!promptText || isChatSending) return;

    const targetKey = threadKey;
    const nowTime = new Date().toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });

    appendMessage(targetKey, {
      id: `u-${Date.now()}`,
      role: "user",
      text: promptText,
      timestamp: nowTime,
    });

    if (!overridePrompt) setChatInput("");
    setIsChatSending(true);
    setErrorMsg(null);

    try {
      const res = await chatsApi.askAgent({
        prompt: promptText,
        sessionId: chatSessionId,
      });

      if (res.success && res.data) {
        if (res.data.sessionId) setChatSessionId(res.data.sessionId);
        setLastChatModel(res.data.modelUsed);

        appendMessage(targetKey, {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: res.data.reply,
          timestamp: new Date().toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
          }),
          modelUsed: res.data.modelUsed,
          pendingRun: res.data.pendingProposal,
        });

        if (res.data.pendingProposal) {
          await loadData(isNewChat ? null : selectedRunId);
          onAgentStateChange();
        }
      }
    } catch (err: any) {
      appendMessage(targetKey, {
        id: `e-${Date.now()}`,
        role: "assistant",
        text: err?.userMessage || err?.message || "Gagal menghubungi agen AI.",
        timestamp: new Date().toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      });
    } finally {
      setIsChatSending(false);
    }
  };

  const handleConfirmChatProposal = async (
    msgId: string,
    run: AgentRunDto,
    approve: boolean,
  ) => {
    try {
      const decisions: ProposalDecisionInput[] = run.proposals.map((p) => ({
        proposalId: p.id,
        decision: approve ? "APPROVED" : "REJECTED",
        payload: approve ? p.payload : undefined,
      }));
      const res = await agentApi.executeRun(run.id, decisions);
      if (res.success) {
        setThreadMap((prev) => ({
          ...prev,
          [threadKey]: (prev[threadKey] || []).map((m) =>
            m.id === msgId ? { ...m, pendingRun: null } : m,
          ),
        }));
        setNotice(
          approve
            ? "Usulan chat disetujui dan disimpan ke workspace."
            : "Usulan chat dibatalkan.",
        );
        await loadData(selectedRunId);
        onAgentStateChange();
      }
    } catch (err: any) {
      setErrorMsg(
        err?.userMessage || err?.message || "Gagal memproses konfirmasi chat.",
      );
    }
  };

  const updateProposalDraft = (
    proposalId: string,
    patch: Partial<ProposalDraftState>,
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [proposalId]: {
        ...(prev[proposalId] || {
          decision: "APPROVED",
          payload: {},
          review_comment: "",
          clarification_note: "",
        }),
        ...patch,
      },
    }));
  };

  const updateDraftPayload = (
    proposalId: string,
    key: string,
    value: unknown,
  ) => {
    setDrafts((prev) => {
      const current = prev[proposalId] || {
        decision: "APPROVED",
        payload: {},
        review_comment: "",
        clarification_note: "",
      };
      const nextPayload = { ...current.payload, [key]: value };
      let nextDecision = current.decision;
      if (
        current.decision === "NEEDS_CLARIFICATION" &&
        nextPayload.assignee_id &&
        nextPayload.due_date
      ) {
        nextDecision = "APPROVED";
      }
      return {
        ...prev,
        [proposalId]: {
          ...current,
          decision: nextDecision,
          payload: nextPayload,
        },
      };
    });
  };

  const handleReviewDecision = async (
    dec: MeetingDecisionDto,
    nextDecision: "APPROVED" | "REJECTED",
  ) => {
    try {
      setErrorMsg(null);
      const res = await agentApi.reviewDecision(dec.id, {
        decision: nextDecision,
        review_comment: decisionComments[dec.id] || "",
      });
      if (res.success && selectedRun) {
        setNotice(`Keputusan "${dec.title}" ditandai ${nextDecision}.`);
        await loadData(selectedRun.id);
      }
    } catch (err: any) {
      setErrorMsg(
        err?.userMessage || err?.message || "Gagal menyimpan tinjauan keputusan.",
      );
    }
  };

  const handleResolveIssue = async (
    iss: UnresolvedIssueDto,
    resolved: boolean,
  ) => {
    try {
      setErrorMsg(null);
      const res = await agentApi.resolveIssue(iss.id, {
        is_resolved: resolved,
        resolution_note: issueNotes[iss.id] || "",
      });
      if (res.success && selectedRun) {
        setNotice(
          resolved
            ? `Isu "${iss.topic}" ditandai selesai.`
            : `Isu "${iss.topic}" dibuka kembali.`,
        );
        await loadData(selectedRun.id);
      }
    } catch (err: any) {
      setErrorMsg(
        err?.userMessage || err?.message || "Gagal memperbarui isu terbuka.",
      );
    }
  };

  const handleSaveClarification = async (proposal: AgentActionProposalDto) => {
    const draft = drafts[proposal.id];
    if (!draft) return;
    try {
      setErrorMsg(null);
      const res = await agentApi.updateProposal(proposal.id, {
        decision: "NEEDS_CLARIFICATION",
        payload: draft.payload,
        review_comment: draft.review_comment,
        clarification_note:
          draft.clarification_note ||
          "Membutuhkan klarifikasi PIC atau tenggat waktu dari tim.",
      });
      if (res.success && selectedRun) {
        setNotice(
          `Item "${draft.payload.title}" disimpan dengan status Perlu Klarifikasi.`,
        );
        await loadData(selectedRun.id);
      }
    } catch (err: any) {
      setErrorMsg(
        err?.userMessage || err?.message || "Gagal menandai klarifikasi.",
      );
    }
  };

  const handleExecuteRun = async (rejectAll = false) => {
    if (!selectedRun) return;
    setErrorMsg(null);
    setNotice(null);

    if (!rejectAll) {
      const unresolvedClarify = selectedRun.proposals.find((p) => {
        const d = drafts[p.id];
        if (!d || d.decision !== "NEEDS_CLARIFICATION") return false;
        const missingPic =
          p.action_type === "CREATE_FOLLOW_UP" && !d.payload.assignee_id;
        const missingDate =
          (p.action_type === "CREATE_FOLLOW_UP" && !d.payload.due_date) ||
          (p.action_type === "SCHEDULE_REMINDER" && !d.payload.timeline_activity);
        return missingPic || missingDate;
      });
      if (unresolvedClarify) {
        setErrorMsg(
          `Item "${drafts[unresolvedClarify.id]?.payload?.title || unresolvedClarify.tool_name}" masih berstatus Perlu Klarifikasi. Lengkapi PIC dan tenggat lalu ubah ke Approve, atau pilih Reject.`,
        );
        return;
      }
    }

    setIsExecuting(true);
    try {
      const decisions: ProposalDecisionInput[] = selectedRun.proposals.map(
        (proposal: AgentActionProposalDto) => {
          const draft = drafts[proposal.id];
          const chosenDecision: ProposalDecisionDto = rejectAll
            ? "REJECTED"
            : draft?.decision || "APPROVED";
          return {
            proposalId: proposal.id,
            decision: chosenDecision,
            payload:
              chosenDecision === "REJECTED"
                ? undefined
                : draft?.payload || proposal.payload,
            review_comment: draft?.review_comment || undefined,
            clarification_note: draft?.clarification_note || undefined,
          };
        },
      );

      const res = await agentApi.executeRun(selectedRun.id, decisions);
      if (!res.success) {
        throw new Error(res.message || "Eksekusi usulan agen gagal.");
      }

      const { approvedCount, followUpsCreated, remindersCreated } =
        res.data.summary;
      setNotice(
        rejectAll
          ? "Seluruh usulan ditolak dan tidak mengubah database workspace."
          : `Berhasil mengeksekusi ${approvedCount} aksi: ${followUpsCreated} Follow-up dan ${remindersCreated} Reminder disimpan.`,
      );
      await loadData(selectedRun.id);
      onAgentStateChange();
    } catch (err: any) {
      setErrorMsg(
        err?.userMessage || err?.message || "Gagal mengeksekusi keputusan HITL.",
      );
    } finally {
      setIsExecuting(false);
    }
  };

  const clarificationCount = selectedRun
    ? selectedRun.proposals.filter(
        (p) =>
          (drafts[p.id]?.decision || p.decision) === "NEEDS_CLARIFICATION",
      ).length
    : 0;

  return (
    <div className="mx-auto flex h-[calc(100vh-8.25rem)] min-h-[560px] w-full max-w-7xl overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950">
      {/* Kolom Kiri: Riwayat Obrolan & Sesi Agen */}
      {showSidebar && (
        <aside className="hidden w-64 shrink-0 flex-col border-r border-zinc-800 bg-zinc-950 md:flex">
          <div className="border-b border-zinc-800 p-3 space-y-2.5">
            <Button
              type="button"
              size="sm"
              onClick={handleStartNewChat}
              className="h-8 w-full justify-start gap-2 bg-zinc-50 text-xs font-medium text-zinc-950 hover:bg-zinc-200"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              Obrolan &amp; Rapat Baru
            </Button>

            <div className="flex gap-1 rounded-md border border-zinc-800 bg-zinc-900 p-1 text-[10px]">
              {[
                { key: "ALL", label: "Semua" },
                { key: "PENDING_APPROVAL", label: "Menunggu" },
                { key: "EXECUTED", label: "Selesai" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key as any)}
                  className={`flex-1 rounded py-1 text-center cursor-pointer ${
                    statusFilter === tab.key
                      ? "bg-zinc-800 font-semibold text-zinc-100"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
            {isLoading && runs.length === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-500">
                Memuat riwayat sesi...
              </p>
            ) : filteredRuns.length === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-500">
                Belum ada riwayat sesi.
              </p>
            ) : (
              filteredRuns.map((run) => {
                const isSelected = !isNewChat && selectedRun?.id === run.id;
                return (
                  <button
                    key={run.id}
                    type="button"
                    onClick={() => handleSelectRun(run.id)}
                    className={`w-full rounded-md border p-2.5 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? "border-zinc-600 bg-zinc-900"
                        : "border-transparent bg-zinc-950 hover:border-zinc-800 hover:bg-zinc-900/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="line-clamp-1 text-xs font-medium text-zinc-100">
                        {run.meeting_title}
                      </span>
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          run.status === "PENDING_APPROVAL"
                            ? "bg-amber-400"
                            : run.status === "EXECUTED"
                              ? "bg-emerald-400"
                              : "bg-zinc-500"
                        }`}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-zinc-500">
                      <span className="truncate">{run.model_used}</span>
                      <span>{run.proposals.length} aksi</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>
      )}

      {/* Kolom Tengah: Stream Percakapan ala ChatGPT */}
      <section className="flex min-w-0 flex-1 flex-col bg-zinc-950">
        {/* Top Bar Workspace Chat */}
        <header className="flex items-center justify-between gap-2 border-b border-zinc-800 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSidebar((v) => !v)}
              title="Tampilkan atau sembunyikan riwayat"
              className="hidden rounded p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100 md:inline-flex cursor-pointer"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-zinc-700 bg-zinc-900 text-zinc-200">
              <Bot className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-xs font-semibold text-zinc-100">
                  {selectedRun ? selectedRun.meeting_title : "MeetUs Agent"}
                </h2>
                <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  {isSimulating || isChatSending ? "Berpikir" : "Siap"}
                </span>
              </div>
              <p className="truncate font-mono text-[10px] text-zinc-500">
                {selectedRun?.model_used || lastChatModel || "gemini-3.1-flash-lite"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleStartNewChat}
              className="h-7 border-zinc-800 px-2 text-[11px] text-zinc-300 md:hidden"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
            </Button>
            {selectedRun && (
              <Button
                type="button"
                size="sm"
                variant={showArtifact ? "secondary" : "outline"}
                onClick={() => setShowArtifact((v) => !v)}
                className="h-7 gap-1.5 border-zinc-800 px-2.5 text-[11px]"
              >
                <PanelRight className="h-3.5 w-3.5" />
                <span>Canvas HITL</span>
                {selectedRun.status === "PENDING_APPROVAL" && (
                  <Badge
                    variant="outline"
                    className="border-amber-700 bg-amber-950/60 px-1 py-0 text-[9px] text-amber-300"
                  >
                    {selectedRun.proposals.length}
                  </Badge>
                )}
              </Button>
            )}
          </div>
        </header>

        {/* Area Pesan Scrollable */}
        <div className="flex-1 overflow-y-auto px-4 py-5">
          <div className="mx-auto max-w-2xl space-y-5">
            {!selectedRun && currentThread.length === 0 ? (
              <div className="space-y-6 pt-6">
                <div className="space-y-2 text-center">
                  <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-200">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-semibold text-zinc-100">
                    Apa yang ingin Anda selesaikan hari ini?
                  </h3>
                  <p className="mx-auto max-w-md text-xs leading-relaxed text-zinc-400">
                    Tanya progres tugas, jadwalkan pengingat lewat chat, atau jalankan analisis rapat MeetUs ke gerbang HITL.
                  </p>
                </div>

                {/* Tombol Cepat Ala ChatGPT */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {scenarios.slice(0, 2).map((scenario) => (
                    <button
                      key={scenario.id}
                      type="button"
                      disabled={isSimulating}
                      onClick={() =>
                        void runSimulation({ scenarioId: scenario.id })
                      }
                      className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3 text-left transition-colors hover:border-zinc-700 hover:bg-zinc-900 cursor-pointer disabled:opacity-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-zinc-100">
                          {scenario.title}
                        </span>
                        <Badge
                          variant="outline"
                          className="border-zinc-700 text-[9px] text-zinc-400"
                        >
                          Simulasi
                        </Badge>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] text-zinc-400">
                        {scenario.transcript}
                      </p>
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => setComposerMode("transcript")}
                    className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3 text-left transition-colors hover:border-zinc-700 hover:bg-zinc-900 cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-100">
                      <FileText className="h-3.5 w-3.5 text-zinc-400" />
                      Analisis Transkrip Kustom
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-400">
                      Tempel catatan rapat untuk mengekstrak Decision, Unresolved Issue, dan tugas.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void handleSendChat(
                        "Tampilkan follow-up mendesak dan antrean persetujuan HITL saat ini.",
                      )
                    }
                    className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3 text-left transition-colors hover:border-zinc-700 hover:bg-zinc-900 cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-100">
                      <Bot className="h-3.5 w-3.5 text-zinc-400" />
                      Cek Follow-up &amp; Pengingat
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-400">
                      Tanyakan tugas aktif, jadwal pengingat terdekat, atau buat reminder baru.
                    </p>
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Percakapan Bawaan Sesi Rapat Terpilih */}
                {selectedRun && (
                  <div className="space-y-4">
                    <div className="flex justify-end">
                      <div className="max-w-[85%] rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-xs text-zinc-100">
                        <div className="mb-1 flex items-center gap-2 font-mono text-[10px] text-zinc-400">
                          <span>Anda</span>
                          <Badge
                            variant="outline"
                            className="border-zinc-700 px-1.5 py-0 text-[9px]"
                          >
                            {selectedRun.source_type}
                          </Badge>
                        </div>
                        <p className="leading-relaxed">
                          Analisis rapat <span className="font-semibold">{selectedRun.meeting_title}</span> dan siapkan rencana eksekusi beserta bukti transkripnya.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-zinc-700 bg-zinc-900 text-zinc-200">
                        <Bot className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-2.5">
                        {/* Accordion Jejak Penalaran AI ala ChatGPT Thinking */}
                        {Array.isArray(selectedRun.reasoning_trace) &&
                          selectedRun.reasoning_trace.length > 0 && (
                            <div className="rounded-lg border border-zinc-800 bg-zinc-900/50">
                              <button
                                type="button"
                                onClick={() => setShowTraceDetail((v) => !v)}
                                className="flex w-full items-center justify-between px-3 py-2 text-left text-[11px] text-zinc-300 hover:text-zinc-100 cursor-pointer"
                              >
                                <span className="flex items-center gap-2 font-mono">
                                  <Wrench className="h-3 w-3 text-zinc-400" />
                                  Jejak Penalaran &amp; Tool •{" "}
                                  {selectedRun.reasoning_trace.length} langkah
                                </span>
                                {showTraceDetail ? (
                                  <ChevronUp className="h-3.5 w-3.5 text-zinc-500" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5 text-zinc-500" />
                                )}
                              </button>
                              {showTraceDetail && (
                                <div className="space-y-2 border-t border-zinc-800 p-3">
                                  {selectedRun.reasoning_trace.map((trace, i) => (
                                    <div
                                      key={`${trace.step}-${i}`}
                                      className="rounded border border-zinc-800 bg-zinc-950 p-2.5 text-[11px]"
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                                        <span className="font-medium text-zinc-200">
                                          {trace.step}. {trace.title}
                                        </span>
                                        {trace.toolName && (
                                          <Badge
                                            variant="outline"
                                            className="border-zinc-700 font-mono text-[9px] text-zinc-400"
                                          >
                                            {trace.toolName}
                                          </Badge>
                                        )}
                                      </div>
                                      <p className="mt-1 text-zinc-400">
                                        {renderInlineMarkdown(trace.detail)}
                                      </p>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                        {/* Ringkasan Naratif Agen */}
                        <div className="space-y-2.5 rounded-xl border border-zinc-800 bg-zinc-900/40 px-4 py-3 text-xs leading-relaxed text-zinc-200">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-zinc-100">
                              Hasil Analisis MeetUs
                            </span>
                            <Badge
                              variant="outline"
                              className={`text-[9px] ${
                                RUN_STATUS_STYLE[selectedRun.status] ||
                                "border-zinc-700"
                              }`}
                            >
                              {RUN_STATUS_TEXT[selectedRun.status] ||
                                selectedRun.status}
                            </Badge>
                          </div>

                          <p className="text-zinc-300">
                            Saya mengekstrak{" "}
                            <span className="font-semibold text-zinc-100">
                              {selectedRun.decisions?.length || 0} Decision
                            </span>
                            ,{" "}
                            <span className="font-semibold text-zinc-100">
                              {selectedRun.issues?.length || 0} Unresolved Issue
                            </span>
                            , dan{" "}
                            <span className="font-semibold text-zinc-100">
                              {selectedRun.proposals.length} Usulan Aksi
                            </span>{" "}
                            dari rapat ini.
                          </p>

                          {clarificationCount > 0 && (
                            <div className="flex items-start gap-2 rounded-md border border-amber-800/70 bg-amber-950/30 px-3 py-2 text-[11px] text-amber-200">
                              <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                              <span>
                                Terdapat {clarificationCount} item tanpa PIC atau tenggat yang saya tahan. Silakan lengkapi di Canvas HITL sebelum dijalankan.
                              </span>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setShowArtifact(true)}
                              className="h-7 gap-1.5 border-zinc-700 text-[11px] text-zinc-200"
                            >
                              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                              Tinjau di Canvas HITL
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Lanjutan Percakapan Chat Langsung */}
                {currentThread.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-2.5 ${
                      msg.role === "user" ? "justify-end" : ""
                    }`}
                  >
                    {msg.role === "assistant" && (
                      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-zinc-700 bg-zinc-900 text-zinc-200">
                        <Bot className="h-3.5 w-3.5" />
                      </div>
                    )}
                    <div
                      className={`max-w-[85%] space-y-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                        msg.role === "user"
                          ? "border-zinc-700 bg-zinc-900 text-zinc-100"
                          : "border-zinc-800 bg-zinc-900/40 text-zinc-200"
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words leading-relaxed">
                        {renderInlineMarkdown(msg.text)}
                      </p>

                      {msg.pendingRun && (
                        <div className="space-y-2 rounded-md border border-zinc-700 bg-zinc-950 p-2.5">
                          <div className="font-mono text-[10px] text-amber-300">
                            Gerbang HITL: {msg.pendingRun.proposals[0]?.payload?.title}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              onClick={() =>
                                void handleConfirmChatProposal(
                                  msg.id,
                                  msg.pendingRun!,
                                  true,
                                )
                              }
                              className="h-7 bg-zinc-50 px-2.5 text-[10px] font-medium text-zinc-950 hover:bg-zinc-200"
                            >
                              Setujui &amp; Jalankan
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                void handleConfirmChatProposal(
                                  msg.id,
                                  msg.pendingRun!,
                                  false,
                                )
                              }
                              className="h-7 border-zinc-700 px-2.5 text-[10px] text-zinc-300"
                            >
                              Tolak
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => handleSelectRun(msg.pendingRun!.id)}
                              className="h-7 px-2 text-[10px] text-zinc-400 hover:text-zinc-100"
                            >
                              Detail Canvas
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {(isChatSending || isSimulating) && (
                  <div className="flex items-center gap-2.5 text-xs text-zinc-400">
                    <div className="flex h-7 w-7 items-center justify-center rounded-full border border-zinc-700 bg-zinc-900">
                      <Bot className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-mono text-[11px]">
                      {isSimulating
                        ? "Agen sedang mengekstrak keputusan, isu, dan tugas..."
                        : "Agen sedang memproses instruksi..."}
                    </span>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </>
            )}
          </div>
        </div>

        {/* Composer Bawah */}
        <div className="border-t border-zinc-800 bg-zinc-950 p-3">
          <div className="mx-auto max-w-2xl space-y-2.5">
            {(errorMsg || notice) && (
              <div
                role={errorMsg ? "alert" : "status"}
                className={`flex items-center gap-2 rounded-md border px-3 py-2 text-[11px] ${
                  errorMsg
                    ? "border-red-900 bg-red-950/40 text-red-200"
                    : "border-emerald-900 bg-emerald-950/30 text-emerald-200"
                }`}
              >
                {errorMsg ? (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-400" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                )}
                <span className="flex-1">{errorMsg || notice}</span>
              </div>
            )}

            {/* Pilihan Mode Input & Skenario */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1 rounded-md border border-zinc-800 bg-zinc-900 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setComposerMode("chat")}
                  className={`rounded px-2.5 py-1 transition-colors cursor-pointer ${
                    composerMode === "chat"
                      ? "bg-zinc-800 font-medium text-zinc-100"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  Tanya Agen
                </button>
                <button
                  type="button"
                  onClick={() => setComposerMode("transcript")}
                  className={`rounded px-2.5 py-1 transition-colors cursor-pointer ${
                    composerMode === "transcript"
                      ? "bg-zinc-800 font-medium text-zinc-100"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  Analisis Transkrip Rapat
                </button>
              </div>

              {scenarios.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  {scenarios.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      disabled={isSimulating}
                      onClick={() => void runSimulation({ scenarioId: s.id })}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900/60 px-2 py-1 text-[10px] text-zinc-300 hover:border-zinc-700 hover:text-zinc-100 cursor-pointer disabled:opacity-50"
                    >
                      <Play className="h-2.5 w-2.5" />
                      {s.category}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {composerMode === "chat" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendChat();
                }}
                className="flex items-end gap-2 rounded-lg border border-zinc-800 bg-zinc-900/60 p-2 focus-within:border-zinc-600"
              >
                <Textarea
                  rows={2}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleSendChat();
                    }
                  }}
                  placeholder="Tulis pertanyaan tugas atau instruksi reminder, contoh: Ingatkan Raka besok jam 10 cek stok..."
                  className="min-h-[42px] resize-none border-0 bg-transparent p-1 text-xs focus-visible:ring-0"
                />
                <Button
                  type="submit"
                  size="sm"
                  aria-label="Kirim pesan ke agen"
                  disabled={!chatInput.trim() || isChatSending}
                  className="h-8 shrink-0 bg-zinc-50 px-3 text-zinc-950 hover:bg-zinc-200"
                >
                  <Send className="h-3.5 w-3.5" />
                </Button>
              </form>
            ) : (
              <div className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-900/60 p-2.5">
                <Input
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="Judul rapat, contoh: Evaluasi Launching Q1"
                  className="h-8 bg-zinc-950 text-xs"
                />
                <div className="flex items-end gap-2">
                  <Textarea
                    rows={3}
                    value={customTranscript}
                    onChange={(e) => setCustomTranscript(e.target.value)}
                    placeholder="Tempel transkrip rapat lengkap di sini..."
                    className="bg-zinc-950 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={isSimulating || !customTranscript.trim()}
                    onClick={() =>
                      void runSimulation({
                        meetingTitle:
                          customTitle.trim() || "Rapat Koordinasi Kustom",
                        customTranscript: customTranscript.trim(),
                      })
                    }
                    className="h-8 shrink-0 gap-1.5 bg-zinc-50 px-3 text-xs font-medium text-zinc-950 hover:bg-zinc-200"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Analisis
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Kolom Kanan: Canvas Kontrol HITL */}
      {selectedRun && showArtifact && (
        <aside className="fixed inset-y-0 right-0 z-40 w-full max-w-md border-l border-zinc-800 bg-zinc-950 lg:static lg:z-auto lg:w-[420px] xl:w-[470px] lg:shrink-0">
          <HitlArtifactPanel
            selectedRun={selectedRun}
            users={users}
            canApprove={canApprove}
            drafts={drafts}
            decisionComments={decisionComments}
            issueNotes={issueNotes}
            isExecuting={isExecuting}
            onUpdateProposalDraft={updateProposalDraft}
            onUpdateDraftPayload={updateDraftPayload}
            onDecisionCommentChange={(id, val) =>
              setDecisionComments((prev) => ({ ...prev, [id]: val }))
            }
            onIssueNoteChange={(id, val) =>
              setIssueNotes((prev) => ({ ...prev, [id]: val }))
            }
            onReviewDecision={(dec, next) =>
              void handleReviewDecision(dec, next)
            }
            onResolveIssue={(iss, resolved) =>
              void handleResolveIssue(iss, resolved)
            }
            onSaveClarification={(proposal) =>
              void handleSaveClarification(proposal)
            }
            onExecuteRun={(rejectAll) => void handleExecuteRun(rejectAll)}
            onClose={() => setShowArtifact(false)}
          />
        </aside>
      )}
    </div>
  );
};
