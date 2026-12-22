import React from "react";
import {
  Bot,
  CheckCircle2,
  XCircle,
  Play,
  Sparkles,
  Wrench,
  ShieldCheck,
  Clock,
  Send,
  CheckSquare,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Quote,
  HelpCircle,
  GitBranch,
  History,
} from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type { UserRole } from "@/types";
import { canManageWorkspace } from "@/lib/permissions";
import {
  agentApi,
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

interface AgentHubScreenProps {
  currentRole: UserRole;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  onAgentStateChange: () => void;
}

interface ProposalDraftState {
  decision: ProposalDecisionDto;
  payload: Record<string, any>;
  review_comment: string;
  clarification_note: string;
}

const ACTION_LABEL: Record<string, string> = {
  CREATE_FOLLOW_UP: "Follow-up & Sub-task",
  CREATE_TASK: "Sub-task Tambahan",
  SCHEDULE_REMINDER: "Jadwal Pengingat",
  SEND_DISCORD_MESSAGE: "Briefing Discord",
};

const RUN_STATUS_STYLE: Record<string, string> = {
  PENDING_APPROVAL: "border-amber-800 bg-amber-950/50 text-amber-300",
  EXECUTED: "border-emerald-800 bg-emerald-950/40 text-emerald-300",
  PARTIALLY_APPROVED: "border-sky-800 bg-sky-950/40 text-sky-300",
  REJECTED: "border-red-900 bg-red-950/40 text-red-300",
  ANALYZING: "border-zinc-700 bg-zinc-900 text-zinc-300",
  FAILED: "border-red-900 bg-red-950/40 text-red-300",
};

const RUN_STATUS_TEXT: Record<string, string> = {
  PENDING_APPROVAL: "Menunggu Persetujuan",
  EXECUTED: "Dieksekusi",
  PARTIALLY_APPROVED: "Sebagian Disetujui",
  REJECTED: "Ditolak",
  ANALYZING: "Menganalisis",
  FAILED: "Gagal",
};

const DECISION_BADGE: Record<string, { label: string; cls: string }> = {
  PENDING: { label: "Menunggu", cls: "border-zinc-700 text-zinc-300" },
  APPROVED: { label: "Disetujui", cls: "border-emerald-800 bg-emerald-950/40 text-emerald-300" },
  EDITED: { label: "Diedit & Disetujui", cls: "border-sky-800 bg-sky-950/40 text-sky-300" },
  NEEDS_CLARIFICATION: { label: "Perlu Klarifikasi", cls: "border-amber-800 bg-amber-950/50 text-amber-300" },
  REJECTED: { label: "Ditolak", cls: "border-red-900 bg-red-950/40 text-red-300" },
};

const formatConfidence = (score: number) => `${Math.round((score || 0) * 100)}%`;

const toDateInput = (iso: unknown) => {
  if (!iso || typeof iso !== "string") return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
};

const isDifferent = (a: unknown, b: unknown) =>
  JSON.stringify(a ?? null) !== JSON.stringify(b ?? null);

export const AgentHubScreen: React.FC<AgentHubScreenProps> = ({
  currentRole,
  searchQuery,
  onAgentStateChange,
}) => {
  const canApprove = canManageWorkspace(currentRole);

  const [scenarios, setScenarios] = React.useState<DemoScenarioDto[]>([]);
  const [selectedScenarioId, setSelectedScenarioId] = React.useState<string>("ambiguous-clarification");
  const [customMode, setCustomMode] = React.useState(false);
  const [customTitle, setCustomTitle] = React.useState("");
  const [customTranscript, setCustomTranscript] = React.useState("");
  const [isSimulating, setIsSimulating] = React.useState(false);

  const [runs, setRuns] = React.useState<AgentRunDto[]>([]);
  const [selectedRunId, setSelectedRunId] = React.useState<string | null>(null);
  const [users, setUsers] = React.useState<UserDto[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [statusFilter, setStatusFilter] = React.useState<"ALL" | "PENDING_APPROVAL" | "EXECUTED">("ALL");
  const [showTraceDetail, setShowTraceDetail] = React.useState(false);

  const [drafts, setDrafts] = React.useState<Record<string, ProposalDraftState>>({});
  const [decisionComments, setDecisionComments] = React.useState<Record<string, string>>({});
  const [issueNotes, setIssueNotes] = React.useState<Record<string, string>>({});
  const [isExecuting, setIsExecuting] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const loadData = React.useCallback(async (preferRunId?: string | null) => {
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
        const targetId =
          preferRunId ||
          selectedRunId ||
          runsRes.data.find((r) => r.status === "PENDING_APPROVAL")?.id ||
          runsRes.data[0]?.id ||
          null;
        setSelectedRunId(targetId);
      }
      setErrorMsg(null);
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal memuat data agen AI.");
    } finally {
      setIsLoading(false);
    }
  }, [selectedRunId]);

  React.useEffect(() => {
    void loadData(null);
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

  const selectedRun =
    runs.find((r) => r.id === selectedRunId) || filteredRuns[0] || null;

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

  const handleRunSimulation = async () => {
    setErrorMsg(null);
    setNotice(null);
    setIsSimulating(true);
    try {
      const payload = customMode
        ? {
            meetingTitle: customTitle.trim() || "Rapat Koordinasi Kustom",
            customTranscript: customTranscript.trim(),
          }
        : { scenarioId: selectedScenarioId };

      const res = await agentApi.simulateMeeting(payload);
      if (!res.success || !res.data?.agentRun) {
        throw new Error(res.message || "Simulasi agen gagal.");
      }

      const createdRun = res.data.agentRun;
      setNotice(
        `MeetUs Agen selesai memproses "${createdRun.meeting_title}" menggunakan ${createdRun.model_used}. Ditemukan ${createdRun.decisions?.length || 0} keputusan, ${createdRun.issues?.length || 0} isu terbuka, dan ${createdRun.proposals.length} usulan aksi.`,
      );
      await loadData(createdRun.id);
      onAgentStateChange();
    } catch (err: any) {
      setErrorMsg(err?.userMessage || err?.message || "Gagal menjalankan simulasi agen.");
    } finally {
      setIsSimulating(false);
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
      setErrorMsg(err?.userMessage || err?.message || "Gagal menyimpan tinjauan keputusan.");
    }
  };

  const handleResolveIssue = async (iss: UnresolvedIssueDto, resolved: boolean) => {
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
      setErrorMsg(err?.userMessage || err?.message || "Gagal memperbarui isu terbuka.");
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
        setNotice(`Item "${draft.payload.title}" disimpan dengan status Perlu Klarifikasi.`);
        await loadData(selectedRun.id);
      }
    } catch (err: any) {
      setErrorMsg(err?.userMessage || err?.message || "Gagal menandai klarifikasi.");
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
        const missingPic = p.action_type === "CREATE_FOLLOW_UP" && !d.payload.assignee_id;
        const missingDate =
          (p.action_type === "CREATE_FOLLOW_UP" && !d.payload.due_date) ||
          (p.action_type === "SCHEDULE_REMINDER" && !d.payload.timeline_activity);
        return missingPic || missingDate;
      });
      if (unresolvedClarify) {
        setErrorMsg(
          `Item "${drafts[unresolvedClarify.id]?.payload?.title || unresolvedClarify.tool_name}" masih berstatus Perlu Klarifikasi. Lengkapi PIC dan tenggat lalu ubah ke Setujui, atau pilih Tolak.`,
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

      const { approvedCount, followUpsCreated, remindersCreated } = res.data.summary;
      setNotice(
        rejectAll
          ? "Seluruh usulan aksi ditolak dan tidak mengubah database workspace."
          : `Berhasil mengeksekusi ${approvedCount} aksi disetujui: ${followUpsCreated} Follow-up dan ${remindersCreated} Reminder dibuat di database.`,
      );
      await loadData(selectedRun.id);
      onAgentStateChange();
    } catch (err: any) {
      setErrorMsg(err?.userMessage || err?.message || "Gagal mengeksekusi keputusan HITL.");
    } finally {
      setIsExecuting(false);
    }
  };

  const activeScenario = scenarios.find((s) => s.id === selectedScenarioId);
  const followUpCandidates = selectedRun
    ? selectedRun.proposals.filter((p) => p.action_type === "CREATE_FOLLOW_UP")
    : [];

  return (
    <div className="mx-auto w-full min-w-0 max-w-7xl space-y-5 pb-16">
      {/* Simulasi Rapat Instan */}
      <Card>
        <CardHeader className="border-b border-zinc-800 pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Sparkles className="h-4 w-4 text-zinc-300" />
                  Simulasi Rapat Instan — MeetUs Decision &amp; Action Management
                </CardTitle>
                <Badge variant="outline" className="border-zinc-700 text-[10px] font-mono">
                  Decision • Action • Unresolved • HITL
                </Badge>
              </div>
              <CardDescription className="mt-1">
                Ekstraksi keputusan disepakati, isu belum selesai, dan usulan tugas lengkap dengan bukti transkrip serta validasi klarifikasi manusia.
              </CardDescription>
            </div>
            <div className="flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 p-1 text-xs">
              <button
                type="button"
                onClick={() => setCustomMode(false)}
                className={`rounded px-2.5 py-1 transition-colors cursor-pointer ${
                  !customMode ? "bg-zinc-800 text-zinc-100 font-medium" : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Skenario Siap Uji
              </button>
              <button
                type="button"
                onClick={() => setCustomMode(true)}
                className={`rounded px-2.5 py-1 transition-colors cursor-pointer ${
                  customMode ? "bg-zinc-800 text-zinc-100 font-medium" : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Transkrip Kustom
              </button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 pt-4">
          {!customMode ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {scenarios.map((scenario) => {
                const selected = scenario.id === selectedScenarioId;
                return (
                  <button
                    key={scenario.id}
                    type="button"
                    onClick={() => setSelectedScenarioId(scenario.id)}
                    className={`rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
                      selected
                        ? "border-zinc-500 bg-zinc-900 text-zinc-100"
                        : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-100">
                        {scenario.title}
                      </span>
                      <Badge variant="outline" className="shrink-0 border-zinc-700 text-[10px]">
                        {scenario.category}
                      </Badge>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-zinc-400">
                      {scenario.transcript}
                    </p>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              <Input
                placeholder="Judul rapat, contoh: Rapat Evaluasi Penjualan Mingguan"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
              />
              <Textarea
                rows={4}
                placeholder="Tempel transkrip rapat di sini. Sertakan kesepakatan, tugas beserta PIC, atau bagian yang belum diputuskan..."
                value={customTranscript}
                onChange={(e) => setCustomTranscript(e.target.value)}
              />
            </div>
          )}

          {!customMode && activeScenario && (
            <div className="rounded-md border border-zinc-800 bg-zinc-900/50 p-3">
              <p className="mb-1 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                Pratinjau Transkrip Terpilih
              </p>
              <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-zinc-300">
                {activeScenario.transcript}
              </pre>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-[11px] text-zinc-500">
              Informasi yang ambigu tidak ditebak oleh AI, melainkan ditandai sebagai Perlu Klarifikasi sebelum eksekusi.
            </span>
            <Button
              type="button"
              onClick={handleRunSimulation}
              disabled={isSimulating || (customMode && !customTranscript.trim())}
              className="bg-zinc-50 text-zinc-950 hover:bg-zinc-200 text-xs font-medium gap-1.5"
            >
              <Play className="h-3.5 w-3.5" />
              {isSimulating ? "Agen Sedang Menganalisis..." : "Jalankan Agen AI"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {(errorMsg || notice) && (
        <div
          role={errorMsg ? "alert" : "status"}
          className={`flex items-center gap-2 rounded-md border px-3 py-2.5 text-xs ${
            errorMsg
              ? "border-red-900 bg-red-950/40 text-red-200"
              : "border-emerald-900 bg-emerald-950/30 text-emerald-200"
          }`}
        >
          {errorMsg ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          )}
          <span>{errorMsg || notice}</span>
        </div>
      )}

      {/* Grid Daftar Eksekusi & Panel Review HITL */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Sidebar Antrean Agen */}
        <Card className="lg:col-span-4 h-fit">
          <CardHeader className="border-b border-zinc-800 pb-3">
            <CardTitle className="text-xs uppercase tracking-wider text-zinc-400">
              Antrean Tinjauan Rapat
            </CardTitle>
            <div className="mt-2 flex gap-1 rounded-md border border-zinc-800 bg-zinc-900 p-1 text-[11px]">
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
                      ? "bg-zinc-800 text-zinc-100 font-semibold"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent className="space-y-2 p-3">
            {isLoading && runs.length === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-500">
                Memuat antrean agen...
              </p>
            ) : filteredRuns.length === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-500">
                Belum ada sesi rapat untuk filter ini.
              </p>
            ) : (
              filteredRuns.map((run) => {
                const isSelected = selectedRun?.id === run.id;
                return (
                  <button
                    key={run.id}
                    type="button"
                    onClick={() => setSelectedRunId(run.id)}
                    className={`w-full rounded-md border p-3 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? "border-zinc-500 bg-zinc-900"
                        : "border-zinc-800 bg-zinc-950 hover:border-zinc-700"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="line-clamp-1 text-xs font-semibold text-zinc-100">
                        {run.meeting_title}
                      </span>
                      <Badge
                        variant="outline"
                        className={`shrink-0 text-[9px] ${
                          RUN_STATUS_STYLE[run.status] || "border-zinc-700 text-zinc-400"
                        }`}
                      >
                        {RUN_STATUS_TEXT[run.status] || run.status}
                      </Badge>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono text-zinc-500">
                      <span>{run.model_used}</span>
                      <span>
                        {run.decisions?.length || 0} keputusan • {run.proposals.length} aksi • {run.issues?.length || 0} isu
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Detail MeetUs: Decision, Action Items HITL, Unresolved Issues, Reasoning Trace */}
        <div className="space-y-5 lg:col-span-8">
          {!selectedRun ? (
            <Card>
              <CardContent className="py-16 text-center text-xs text-zinc-500">
                Pilih sesi rapat di sebelah kiri atau jalankan Simulasi Rapat Instan di atas.
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Header & Reasoning Trace */}
              <Card>
                <CardHeader className="border-b border-zinc-800 pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-sm">
                        <Bot className="h-4 w-4 text-zinc-300" />
                        {selectedRun.meeting_title}
                      </CardTitle>
                      <CardDescription className="mt-1 font-mono text-[11px]">
                        Model: {selectedRun.model_used} • Sumber: {selectedRun.source_type}
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant="outline"
                        className={`text-[10px] ${
                          RUN_STATUS_STYLE[selectedRun.status] || "border-zinc-700"
                        }`}
                      >
                        {RUN_STATUS_TEXT[selectedRun.status] || selectedRun.status}
                      </Badge>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setShowTraceDetail((v) => !v)}
                        className="h-7 px-2 text-xs text-zinc-400"
                      >
                        Jejak Penalaran
                        {showTraceDetail ? (
                          <ChevronUp className="ml-1 h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="ml-1 h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                {showTraceDetail && (
                  <CardContent className="space-y-2.5 pt-4">
                    {Array.isArray(selectedRun.reasoning_trace) &&
                      selectedRun.reasoning_trace.map((trace, idx) => (
                        <div
                          key={`${trace.step}-${idx}`}
                          className="rounded-md border border-zinc-800 bg-zinc-900/50 p-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="flex h-5 w-5 items-center justify-center rounded bg-zinc-800 font-mono text-[10px] font-semibold text-zinc-200">
                                {trace.step}
                              </span>
                              <span className="font-semibold text-zinc-100">
                                {trace.title}
                              </span>
                            </div>
                            {trace.toolName && (
                              <Badge
                                variant="outline"
                                className="border-zinc-700 font-mono text-[10px] text-zinc-300 gap-1"
                              >
                                <Wrench className="h-2.5 w-2.5" />
                                {trace.toolName}
                              </Badge>
                            )}
                          </div>
                          <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">
                            {trace.detail}
                          </p>
                        </div>
                      ))}
                  </CardContent>
                )}
              </Card>

              {/* 1. Decisions Disepakati */}
              <Card>
                <CardHeader className="border-b border-zinc-800 pb-3">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    Decision yang Disepakati • {selectedRun.decisions?.length || 0} item
                  </CardTitle>
                  <CardDescription>
                    Keputusan final yang benar-benar disepakati tim beserta bukti kutipan percakapan.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 pt-4">
                  {!selectedRun.decisions || selectedRun.decisions.length === 0 ? (
                    <p className="text-xs text-zinc-500">
                      Tidak ada keputusan final yang diekstrak dari sesi rapat ini.
                    </p>
                  ) : (
                    selectedRun.decisions.map((dec) => {
                      const badge = DECISION_BADGE[dec.decision] || DECISION_BADGE.PENDING;
                      return (
                        <div
                          key={dec.id}
                          className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3.5 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <h4 className="text-xs font-semibold text-zinc-100">
                                {dec.title}
                              </h4>
                              <p className="mt-1 text-[11px] text-zinc-400 leading-relaxed">
                                {dec.summary}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Badge variant="outline" className="border-zinc-800 font-mono text-[10px]">
                                Keyakinan {formatConfidence(dec.confidence_score)}
                              </Badge>
                              <Badge variant="outline" className={`text-[10px] ${badge.cls}`}>
                                {badge.label}
                              </Badge>
                            </div>
                          </div>

                          {dec.transcript_quote && (
                            <div className="rounded border-l-2 border-emerald-700 bg-zinc-950 px-3 py-2 text-[11px] text-zinc-300">
                              <div className="mb-0.5 flex items-center gap-1 text-[10px] font-mono text-zinc-500">
                                <Quote className="h-3 w-3" />
                                Bukti Transkrip {dec.speaker_name ? `• ${dec.speaker_name}` : ""}
                              </div>
                              <p className="italic">&ldquo;{dec.transcript_quote}&rdquo;</p>
                            </div>
                          )}

                          {canApprove && (
                            <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
                              <Input
                                placeholder="Catatan review keputusan..."
                                value={decisionComments[dec.id] || ""}
                                onChange={(e) =>
                                  setDecisionComments((prev) => ({
                                    ...prev,
                                    [dec.id]: e.target.value,
                                  }))
                                }
                                className="h-8 text-xs"
                              />
                              <div className="flex shrink-0 gap-1.5">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => void handleReviewDecision(dec, "APPROVED")}
                                  className="h-8 border-emerald-800 text-[11px] text-emerald-300 hover:bg-emerald-950/50"
                                >
                                  Approve
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => void handleReviewDecision(dec, "REJECTED")}
                                  className="h-8 border-red-900 text-[11px] text-red-300 hover:bg-red-950/40"
                                >
                                  Reject
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>

              {/* 2. Unresolved Issues */}
              <Card>
                <CardHeader className="border-b border-zinc-800 pb-3">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <HelpCircle className="h-4 w-4 text-amber-400" />
                    Unresolved Issues • {selectedRun.issues?.length || 0} item
                  </CardTitle>
                  <CardDescription>
                    Topik atau pertanyaan yang belum disepakati tim agar tidak dianggap sebagai keputusan final.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 pt-4">
                  {!selectedRun.issues || selectedRun.issues.length === 0 ? (
                    <p className="text-xs text-zinc-500">
                      Tidak ada isu menggantung pada rapat ini.
                    </p>
                  ) : (
                    selectedRun.issues.map((iss) => (
                      <div
                        key={iss.id}
                        className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3.5 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h4 className="text-xs font-semibold text-zinc-100">
                              {iss.topic}
                            </h4>
                            <p className="mt-1 text-[11px] text-zinc-400 leading-relaxed">
                              {iss.question}
                            </p>
                          </div>
                          <Badge
                            variant="outline"
                            className={`text-[10px] ${
                              iss.is_resolved
                                ? "border-emerald-800 bg-emerald-950/40 text-emerald-300"
                                : "border-amber-800 bg-amber-950/50 text-amber-300"
                            }`}
                          >
                            {iss.is_resolved ? "Terselesaikan" : "Belum Sepakat"}
                          </Badge>
                        </div>

                        {iss.transcript_quote && (
                          <div className="rounded border-l-2 border-amber-700 bg-zinc-950 px-3 py-2 text-[11px] text-zinc-300">
                            <div className="mb-0.5 flex items-center gap-1 text-[10px] font-mono text-zinc-500">
                              <Quote className="h-3 w-3" />
                              Bukti Transkrip {iss.speaker_name ? `• ${iss.speaker_name}` : ""}
                            </div>
                            <p className="italic">&ldquo;{iss.transcript_quote}&rdquo;</p>
                          </div>
                        )}

                        {canApprove && (
                          <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
                            <Input
                              placeholder="Tulis catatan resolusi jika sudah diputuskan..."
                              value={issueNotes[iss.id] || ""}
                              onChange={(e) =>
                                setIssueNotes((prev) => ({
                                  ...prev,
                                  [iss.id]: e.target.value,
                                }))
                              }
                              className="h-8 text-xs"
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => void handleResolveIssue(iss, !iss.is_resolved)}
                              className="h-8 shrink-0 border-zinc-700 text-[11px] text-zinc-200"
                            >
                              {iss.is_resolved ? "Buka Kembali" : "Tandai Selesai"}
                            </Button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              {/* 3. Action Items & Gerbang Persetujuan HITL */}
              <Card>
                <CardHeader className="border-b border-zinc-800 pb-3">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    Action Items &amp; Gerbang Persetujuan Human-in-the-Loop
                  </CardTitle>
                  <CardDescription>
                    Tinjau bukti transkrip, lengkapi bagian Perlu Klarifikasi, edit detail jika perlu, lalu setujui sebelum dieksekusi ke database.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 pt-4">
                  {selectedRun.proposals.map((proposal) => {
                    const isEditable =
                      selectedRun.status === "PENDING_APPROVAL" && canApprove;
                    const draft = drafts[proposal.id] || {
                      decision: proposal.decision === "PENDING" ? "APPROVED" : proposal.decision,
                      payload: proposal.payload,
                      review_comment: proposal.review_comment || "",
                      clarification_note: proposal.clarification_note || "",
                    };

                    const badge = DECISION_BADGE[draft.decision] || DECISION_BADGE.PENDING;
                    const payloadModified =
                      proposal.original_payload &&
                      isDifferent(proposal.original_payload, draft.payload);

                    return (
                      <div
                        key={proposal.id}
                        className={`rounded-lg border p-3.5 space-y-3 transition-colors ${
                          draft.decision === "REJECTED"
                            ? "border-zinc-800/80 bg-zinc-950/60 opacity-65"
                            : draft.decision === "NEEDS_CLARIFICATION"
                              ? "border-amber-800/70 bg-amber-950/15"
                              : "border-zinc-700 bg-zinc-900/60"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="outline" className="border-zinc-700 text-[10px]">
                              {ACTION_LABEL[proposal.action_type] || proposal.action_type}
                            </Badge>
                            <Badge variant="outline" className="border-zinc-800 font-mono text-[10px] text-zinc-300">
                              Keyakinan {formatConfidence(proposal.confidence_score)}
                            </Badge>
                            <Badge variant="outline" className={`text-[10px] ${badge.cls}`}>
                              {badge.label}
                            </Badge>
                            {proposal.is_executed && (
                              <Badge variant="outline" className="border-emerald-800 text-[10px] text-emerald-300">
                                EXECUTED
                              </Badge>
                            )}
                          </div>

                          {isEditable && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  updateProposalDraft(proposal.id, { decision: "APPROVED" })
                                }
                                className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                                  draft.decision === "APPROVED" || draft.decision === "EDITED"
                                    ? "border-emerald-700 bg-emerald-950/60 text-emerald-200"
                                    : "border-zinc-800 text-zinc-400 hover:text-zinc-200"
                                }`}
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateProposalDraft(proposal.id, {
                                    decision: "NEEDS_CLARIFICATION",
                                  })
                                }
                                className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                                  draft.decision === "NEEDS_CLARIFICATION"
                                    ? "border-amber-700 bg-amber-950/60 text-amber-200"
                                    : "border-zinc-800 text-zinc-400 hover:text-zinc-200"
                                }`}
                              >
                                <HelpCircle className="h-3 w-3" />
                                Clarify
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateProposalDraft(proposal.id, { decision: "REJECTED" })
                                }
                                className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                                  draft.decision === "REJECTED"
                                    ? "border-red-800 bg-red-950/50 text-red-200"
                                    : "border-zinc-800 text-zinc-400 hover:text-zinc-200"
                                }`}
                              >
                                <XCircle className="h-3 w-3" />
                                Reject
                              </button>
                            </div>
                          )}
                        </div>

                        {(proposal.clarification_note || draft.decision === "NEEDS_CLARIFICATION") && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-800/70 bg-amber-950/40 px-3 py-2 text-[11px] text-amber-200">
                            <div className="flex items-start gap-2">
                              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                              <span>
                                {draft.clarification_note ||
                                  "Informasi PIC atau tenggat belum lengkap. Lengkapi kolom di bawah agar siap disetujui."}
                              </span>
                            </div>
                            {isEditable && draft.decision === "NEEDS_CLARIFICATION" && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => void handleSaveClarification(proposal)}
                                className="h-7 border-amber-700 text-[10px] text-amber-200 hover:bg-amber-950/60"
                              >
                                Simpan Status Klarifikasi
                              </Button>
                            )}
                          </div>
                        )}

                        {proposal.transcript_quote && (
                          <div className="rounded border-l-2 border-zinc-600 bg-zinc-950 px-3 py-2 text-[11px] text-zinc-300">
                            <div className="mb-0.5 flex items-center gap-1 text-[10px] font-mono text-zinc-500">
                              <Quote className="h-3 w-3" />
                              Bukti Transkrip
                            </div>
                            <p className="italic">&ldquo;{proposal.transcript_quote}&rdquo;</p>
                          </div>
                        )}

                        <p className="text-[11px] text-zinc-400">
                          Validasi konteks: {proposal.rationale}
                        </p>

                        {proposal.action_type === "CREATE_FOLLOW_UP" && (
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            <div className="sm:col-span-2">
                              <label className="mb-1 block text-[10px] text-zinc-400">
                                Judul Follow-up
                              </label>
                              <Input
                                disabled={!isEditable || draft.decision === "REJECTED"}
                                value={String(draft.payload.title || "")}
                                onChange={(e) =>
                                  updateDraftPayload(proposal.id, "title", e.target.value)
                                }
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="mb-1 block text-[10px] text-zinc-400">
                                Deskripsi Tugas
                              </label>
                              <Textarea
                                rows={2}
                                disabled={!isEditable || draft.decision === "REJECTED"}
                                value={String(draft.payload.description || "")}
                                onChange={(e) =>
                                  updateDraftPayload(proposal.id, "description", e.target.value)
                                }
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[10px] text-zinc-400">
                                Penanggung Jawab
                              </label>
                              <select
                                disabled={!isEditable || draft.decision === "REJECTED"}
                                value={String(draft.payload.assignee_id || "")}
                                onChange={(e) =>
                                  updateDraftPayload(
                                    proposal.id,
                                    "assignee_id",
                                    e.target.value || null,
                                  )
                                }
                                className={`h-9 w-full rounded-md border bg-zinc-950 px-3 text-xs text-zinc-100 disabled:opacity-60 ${
                                  !draft.payload.assignee_id
                                    ? "border-amber-700"
                                    : "border-zinc-800"
                                }`}
                              >
                                <option value="">Belum dipilih — wajib klarifikasi</option>
                                {users.map((u) => (
                                  <option key={u.id} value={u.id}>
                                    {u.username} — {u.email}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="mb-1 block text-[10px] text-zinc-400">
                                  Prioritas
                                </label>
                                <select
                                  disabled={!isEditable || draft.decision === "REJECTED"}
                                  value={String(draft.payload.priority || "MEDIUM")}
                                  onChange={(e) =>
                                    updateDraftPayload(proposal.id, "priority", e.target.value)
                                  }
                                  className="h-9 w-full rounded-md border border-zinc-800 bg-zinc-950 px-2 text-xs text-zinc-100 disabled:opacity-60"
                                >
                                  <option value="HIGH">HIGH</option>
                                  <option value="MEDIUM">MEDIUM</option>
                                  <option value="LOW">LOW</option>
                                </select>
                              </div>
                              <div>
                                <label className="mb-1 block text-[10px] text-zinc-400">
                                  Tenggat
                                </label>
                                <Input
                                  type="date"
                                  disabled={!isEditable || draft.decision === "REJECTED"}
                                  value={toDateInput(draft.payload.due_date)}
                                  className={!draft.payload.due_date ? "border-amber-700" : ""}
                                  onChange={(e) =>
                                    updateDraftPayload(
                                      proposal.id,
                                      "due_date",
                                      e.target.value ? `${e.target.value}T17:00:00.000Z` : null,
                                    )
                                  }
                                />
                              </div>
                            </div>

                            {followUpCandidates.length > 1 && (
                              <div className="sm:col-span-2">
                                <label className="mb-1 flex items-center gap-1 text-[10px] text-zinc-400">
                                  <GitBranch className="h-3 w-3" />
                                  Dependensi Tugas
                                </label>
                                <select
                                  disabled={!isEditable || draft.decision === "REJECTED"}
                                  value={String(draft.payload.depends_on_title || "")}
                                  onChange={(e) =>
                                    updateDraftPayload(
                                      proposal.id,
                                      "depends_on_title",
                                      e.target.value || null,
                                    )
                                  }
                                  className="h-9 w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 text-xs text-zinc-100 disabled:opacity-60"
                                >
                                  <option value="">Tidak bergantung tugas lain</option>
                                  {followUpCandidates
                                    .filter((cand) => cand.id !== proposal.id)
                                    .map((cand) => (
                                      <option
                                        key={cand.id}
                                        value={String(cand.payload.title || "")}
                                      >
                                        Menunggu: {String(cand.payload.title || "")}
                                      </option>
                                    ))}
                                </select>
                              </div>
                            )}

                            {Array.isArray(draft.payload.tasks) &&
                              draft.payload.tasks.length > 0 && (
                                <div className="sm:col-span-2 rounded border border-zinc-800 bg-zinc-950 p-2.5">
                                  <div className="mb-1 flex items-center gap-1.5 text-[10px] font-medium text-zinc-400">
                                    <CheckSquare className="h-3 w-3" />
                                    Pecahan Sub-task • {draft.payload.tasks.length} item
                                  </div>
                                  <ul className="space-y-1 text-[11px] text-zinc-300">
                                    {draft.payload.tasks.map((t: string, i: number) => (
                                      <li key={i}>• {t}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                          </div>
                        )}

                        {proposal.action_type === "SCHEDULE_REMINDER" && (
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            <div className="sm:col-span-2">
                              <label className="mb-1 block text-[10px] text-zinc-400">
                                Judul Pengingat
                              </label>
                              <Input
                                disabled={!isEditable || draft.decision === "REJECTED"}
                                value={String(draft.payload.title || "")}
                                onChange={(e) =>
                                  updateDraftPayload(proposal.id, "title", e.target.value)
                                }
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[10px] text-zinc-400">
                                Penerima Pengingat
                              </label>
                              <select
                                disabled={!isEditable || draft.decision === "REJECTED"}
                                value={String(draft.payload.user_id || "")}
                                onChange={(e) =>
                                  updateDraftPayload(proposal.id, "user_id", e.target.value)
                                }
                                className="h-9 w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 text-xs text-zinc-100 disabled:opacity-60"
                              >
                                <option value="">Pilih penerima</option>
                                {users.map((u) => (
                                  <option key={u.id} value={u.id}>
                                    {u.username} — {u.email}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="mb-1 block text-[10px] text-zinc-400">
                                Waktu Jadwal
                              </label>
                              <div className="flex h-9 items-center gap-2 rounded-md border border-zinc-800 bg-zinc-950 px-3 font-mono text-xs text-zinc-300">
                                <Clock className="h-3.5 w-3.5 text-zinc-500" />
                                {draft.payload.timeline_activity
                                  ? new Date(draft.payload.timeline_activity).toLocaleString("id-ID")
                                  : "Perlu jadwal"}
                              </div>
                            </div>
                          </div>
                        )}

                        {proposal.action_type === "SEND_DISCORD_MESSAGE" && (
                          <div>
                            <label className="mb-1 block text-[10px] text-zinc-400">
                              Isi Pesan Briefing Discord
                            </label>
                            <Textarea
                              rows={3}
                              disabled={!isEditable || draft.decision === "REJECTED"}
                              value={String(draft.payload.message || "")}
                              onChange={(e) =>
                                updateDraftPayload(proposal.id, "message", e.target.value)
                              }
                            />
                          </div>
                        )}

                        {/* Komentar Reviewer & Audit Trail Sebelum-Sesudah */}
                        <div>
                          <label className="mb-1 block text-[10px] text-zinc-400">
                            Komentar Review Manusia
                          </label>
                          <Input
                            disabled={!isEditable}
                            placeholder="Opsional: alasan perubahan atau persetujuan..."
                            value={draft.review_comment}
                            onChange={(e) =>
                              updateProposalDraft(proposal.id, {
                                review_comment: e.target.value,
                              })
                            }
                            className="h-8 text-xs"
                          />
                        </div>

                        {(payloadModified || proposal.reviewed_at) && (
                          <div className="rounded-md border border-zinc-800 bg-zinc-950 p-2.5 text-[10px] text-zinc-400 space-y-1">
                            <div className="flex items-center gap-1.5 font-mono text-zinc-300">
                              <History className="h-3 w-3" />
                              Audit Trail Perubahan
                              {proposal.reviewed_by?.username
                                ? ` • Reviewer: ${proposal.reviewed_by.username}`
                                : ""}
                              {proposal.reviewed_at
                                ? ` • ${new Date(proposal.reviewed_at).toLocaleString("id-ID")}`
                                : ""}
                            </div>
                            {payloadModified && proposal.original_payload && (
                              <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2 font-mono">
                                <div className="rounded border border-zinc-800 p-1.5">
                                  <div className="text-zinc-500">Sebelum Review</div>
                                  <div className="text-zinc-300">
                                    Judul: {String(proposal.original_payload.title || "-")}
                                  </div>
                                  <div>
                                    Prioritas: {String(proposal.original_payload.priority || "-")}
                                  </div>
                                </div>
                                <div className="rounded border border-zinc-800 p-1.5">
                                  <div className="text-zinc-500">Sesudah Edit</div>
                                  <div className="text-zinc-200">
                                    Judul: {String(draft.payload.title || "-")}
                                  </div>
                                  <div>
                                    Prioritas: {String(draft.payload.priority || "-")}
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {selectedRun.status === "PENDING_APPROVAL" && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-3">
                      {!canApprove ? (
                        <p className="text-xs text-amber-300">
                          Hanya Admin atau Project Manager yang dapat menyetujui dan mengeksekusi aksi agen.
                        </p>
                      ) : (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={isExecuting}
                            onClick={() => handleExecuteRun(true)}
                            className="border-red-900/70 text-red-300 hover:bg-red-950/40 text-xs"
                          >
                            Tolak Semua
                          </Button>
                          <Button
                            type="button"
                            disabled={isExecuting}
                            onClick={() => handleExecuteRun(false)}
                            className="bg-zinc-50 text-zinc-950 hover:bg-zinc-200 text-xs font-medium gap-1.5"
                          >
                            <Send className="h-3.5 w-3.5" />
                            {isExecuting ? "Mengeksekusi..." : "Setujui & Jalankan Aksi Terpilih"}
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
