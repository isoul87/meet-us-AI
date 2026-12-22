import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CheckSquare,
  Clock,
  GitBranch,
  HelpCircle,
  History,
  Quote,
  Send,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type {
  AgentActionProposalDto,
  AgentRunDto,
  MeetingDecisionDto,
  UnresolvedIssueDto,
  UserDto,
} from "@/services/api";
import {
  ACTION_LABEL,
  DECISION_BADGE,
  RUN_STATUS_STYLE,
  RUN_STATUS_TEXT,
  formatConfidence,
  isDifferent,
  toDateInput,
  type ProposalDraftState,
} from "./agentConstants";

interface HitlArtifactPanelProps {
  selectedRun: AgentRunDto;
  users: UserDto[];
  canApprove: boolean;
  drafts: Record<string, ProposalDraftState>;
  decisionComments: Record<string, string>;
  issueNotes: Record<string, string>;
  isExecuting: boolean;
  onUpdateProposalDraft: (
    proposalId: string,
    patch: Partial<ProposalDraftState>,
  ) => void;
  onUpdateDraftPayload: (
    proposalId: string,
    key: string,
    value: unknown,
  ) => void;
  onDecisionCommentChange: (decisionId: string, comment: string) => void;
  onIssueNoteChange: (issueId: string, note: string) => void;
  onReviewDecision: (
    dec: MeetingDecisionDto,
    nextDecision: "APPROVED" | "REJECTED",
  ) => void;
  onResolveIssue: (iss: UnresolvedIssueDto, resolved: boolean) => void;
  onSaveClarification: (proposal: AgentActionProposalDto) => void;
  onExecuteRun: (rejectAll?: boolean) => void;
  onClose?: () => void;
}

type CanvasTab = "proposals" | "decisions" | "issues";

export const HitlArtifactPanel: React.FC<HitlArtifactPanelProps> = ({
  selectedRun,
  users,
  canApprove,
  drafts,
  decisionComments,
  issueNotes,
  isExecuting,
  onUpdateProposalDraft,
  onUpdateDraftPayload,
  onDecisionCommentChange,
  onIssueNoteChange,
  onReviewDecision,
  onResolveIssue,
  onSaveClarification,
  onExecuteRun,
  onClose,
}) => {
  const [canvasTab, setCanvasTab] = React.useState<CanvasTab>("proposals");

  React.useEffect(() => {
    setCanvasTab("proposals");
  }, [selectedRun.id]);

  const followUpCandidates = selectedRun.proposals.filter(
    (p) => p.action_type === "CREATE_FOLLOW_UP",
  );
  const decisionsCount = selectedRun.decisions?.length || 0;
  const issuesCount = selectedRun.issues?.length || 0;
  const proposalsCount = selectedRun.proposals.length;

  return (
    <div className="flex h-full min-h-0 flex-col bg-zinc-950">
      {/* Header Canvas */}
      <div className="border-b border-zinc-800 px-4 py-3 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
              <span className="truncate text-xs font-semibold text-zinc-100">
                Canvas Kontrol HITL
              </span>
              <Badge
                variant="outline"
                className={`shrink-0 text-[9px] ${
                  RUN_STATUS_STYLE[selectedRun.status] || "border-zinc-700"
                }`}
              >
                {RUN_STATUS_TEXT[selectedRun.status] || selectedRun.status}
              </Badge>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-zinc-400">
              {selectedRun.meeting_title}
            </p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup panel HITL"
              className="rounded p-1 text-zinc-500 hover:bg-zinc-900 hover:text-zinc-200 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex gap-1 rounded-md border border-zinc-800 bg-zinc-900 p-1 text-[11px]">
          {[
            { key: "proposals" as CanvasTab, label: `Aksi • ${proposalsCount}` },
            { key: "decisions" as CanvasTab, label: `Decision • ${decisionsCount}` },
            { key: "issues" as CanvasTab, label: `Isu • ${issuesCount}` },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setCanvasTab(tab.key)}
              className={`flex-1 rounded py-1 text-center transition-colors cursor-pointer ${
                canvasTab === tab.key
                  ? "bg-zinc-800 font-semibold text-zinc-100"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Konten Scrollable Canvas */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {canvasTab === "proposals" && (
          <>
            {proposalsCount === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-500">
                Tidak ada usulan aksi untuk sesi ini.
              </p>
            ) : (
              selectedRun.proposals.map((proposal) => {
                const isEditable =
                  selectedRun.status === "PENDING_APPROVAL" && canApprove;
                const draft = drafts[proposal.id] || {
                  decision:
                    proposal.decision === "PENDING" ? "APPROVED" : proposal.decision,
                  payload: proposal.payload,
                  review_comment: proposal.review_comment || "",
                  clarification_note: proposal.clarification_note || "",
                };
                const badge =
                  DECISION_BADGE[draft.decision] || DECISION_BADGE.PENDING;
                const payloadModified =
                  proposal.original_payload &&
                  isDifferent(proposal.original_payload, draft.payload);

                return (
                  <div
                    key={proposal.id}
                    className={`space-y-3 rounded-lg border p-3 transition-colors ${
                      draft.decision === "REJECTED"
                        ? "border-zinc-800/80 bg-zinc-950/60 opacity-65"
                        : draft.decision === "NEEDS_CLARIFICATION"
                          ? "border-amber-800/70 bg-amber-950/15"
                          : "border-zinc-800 bg-zinc-900/50"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant="outline"
                          className="border-zinc-700 text-[10px]"
                        >
                          {ACTION_LABEL[proposal.action_type] ||
                            proposal.action_type}
                        </Badge>
                        <Badge
                          variant="outline"
                          className="border-zinc-800 font-mono text-[10px] text-zinc-300"
                        >
                          {formatConfidence(proposal.confidence_score)}
                        </Badge>
                        <Badge
                          variant="outline"
                          className={`text-[10px] ${badge.cls}`}
                        >
                          {badge.label}
                        </Badge>
                      </div>

                      {isEditable && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateProposalDraft(proposal.id, {
                                decision: "APPROVED",
                              })
                            }
                            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-medium cursor-pointer ${
                              draft.decision === "APPROVED" ||
                              draft.decision === "EDITED"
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
                              onUpdateProposalDraft(proposal.id, {
                                decision: "NEEDS_CLARIFICATION",
                              })
                            }
                            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-medium cursor-pointer ${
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
                              onUpdateProposalDraft(proposal.id, {
                                decision: "REJECTED",
                              })
                            }
                            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-medium cursor-pointer ${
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

                    {(proposal.clarification_note ||
                      draft.decision === "NEEDS_CLARIFICATION") && (
                      <div className="space-y-2 rounded-md border border-amber-800/70 bg-amber-950/40 px-2.5 py-2 text-[11px] text-amber-200">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                          <span>
                            {draft.clarification_note ||
                              "Informasi PIC atau tenggat belum lengkap. Lengkapi kolom di bawah agar siap disetujui."}
                          </span>
                        </div>
                        {isEditable &&
                          draft.decision === "NEEDS_CLARIFICATION" && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => onSaveClarification(proposal)}
                              className="h-7 border-amber-700 text-[10px] text-amber-200 hover:bg-amber-950/60"
                            >
                              Simpan Status Klarifikasi
                            </Button>
                          )}
                      </div>
                    )}

                    {proposal.transcript_quote && (
                      <div className="rounded border-l-2 border-zinc-600 bg-zinc-950 px-2.5 py-1.5 text-[11px] text-zinc-300">
                        <div className="mb-0.5 flex items-center gap-1 font-mono text-[10px] text-zinc-500">
                          <Quote className="h-3 w-3" />
                          Bukti Transkrip
                        </div>
                        <p className="italic">
                          &ldquo;{proposal.transcript_quote}&rdquo;
                        </p>
                      </div>
                    )}

                    <p className="text-[11px] text-zinc-400">
                      {proposal.rationale}
                    </p>

                    {proposal.action_type === "CREATE_FOLLOW_UP" && (
                      <div className="space-y-2">
                        <div>
                          <label className="mb-1 block text-[10px] text-zinc-400">
                            Judul Follow-up
                          </label>
                          <Input
                            disabled={!isEditable || draft.decision === "REJECTED"}
                            value={String(draft.payload.title || "")}
                            onChange={(e) =>
                              onUpdateDraftPayload(
                                proposal.id,
                                "title",
                                e.target.value,
                              )
                            }
                            className="h-8 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] text-zinc-400">
                            Deskripsi
                          </label>
                          <Textarea
                            rows={2}
                            disabled={!isEditable || draft.decision === "REJECTED"}
                            value={String(draft.payload.description || "")}
                            onChange={(e) =>
                              onUpdateDraftPayload(
                                proposal.id,
                                "description",
                                e.target.value,
                              )
                            }
                            className="text-xs"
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
                              onUpdateDraftPayload(
                                proposal.id,
                                "assignee_id",
                                e.target.value || null,
                              )
                            }
                            className={`h-8 w-full rounded-md border bg-zinc-950 px-2.5 text-xs text-zinc-100 disabled:opacity-60 ${
                              !draft.payload.assignee_id
                                ? "border-amber-700"
                                : "border-zinc-800"
                            }`}
                          >
                            <option value="">
                              Belum dipilih — wajib klarifikasi
                            </option>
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
                              disabled={
                                !isEditable || draft.decision === "REJECTED"
                              }
                              value={String(draft.payload.priority || "MEDIUM")}
                              onChange={(e) =>
                                onUpdateDraftPayload(
                                  proposal.id,
                                  "priority",
                                  e.target.value,
                                )
                              }
                              className="h-8 w-full rounded-md border border-zinc-800 bg-zinc-950 px-2 text-xs text-zinc-100 disabled:opacity-60"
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
                              disabled={
                                !isEditable || draft.decision === "REJECTED"
                              }
                              value={toDateInput(draft.payload.due_date)}
                              className={`h-8 text-xs ${
                                !draft.payload.due_date ? "border-amber-700" : ""
                              }`}
                              onChange={(e) =>
                                onUpdateDraftPayload(
                                  proposal.id,
                                  "due_date",
                                  e.target.value
                                    ? `${e.target.value}T17:00:00.000Z`
                                    : null,
                                )
                              }
                            />
                          </div>
                        </div>

                        {followUpCandidates.length > 1 && (
                          <div>
                            <label className="mb-1 flex items-center gap-1 text-[10px] text-zinc-400">
                              <GitBranch className="h-3 w-3" />
                              Dependensi Tugas
                            </label>
                            <select
                              disabled={
                                !isEditable || draft.decision === "REJECTED"
                              }
                              value={String(
                                draft.payload.depends_on_title || "",
                              )}
                              onChange={(e) =>
                                onUpdateDraftPayload(
                                  proposal.id,
                                  "depends_on_title",
                                  e.target.value || null,
                                )
                              }
                              className="h-8 w-full rounded-md border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-100 disabled:opacity-60"
                            >
                              <option value="">
                                Tidak bergantung tugas lain
                              </option>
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
                            <div className="rounded border border-zinc-800 bg-zinc-950 p-2">
                              <div className="mb-1 flex items-center gap-1.5 text-[10px] font-medium text-zinc-400">
                                <CheckSquare className="h-3 w-3" />
                                Sub-task • {draft.payload.tasks.length} item
                              </div>
                              <ul className="space-y-0.5 text-[11px] text-zinc-300">
                                {draft.payload.tasks.map(
                                  (t: string, i: number) => (
                                    <li key={i}>• {t}</li>
                                  ),
                                )}
                              </ul>
                            </div>
                          )}
                      </div>
                    )}

                    {proposal.action_type === "SCHEDULE_REMINDER" && (
                      <div className="space-y-2">
                        <div>
                          <label className="mb-1 block text-[10px] text-zinc-400">
                            Judul Pengingat
                          </label>
                          <Input
                            disabled={!isEditable || draft.decision === "REJECTED"}
                            value={String(draft.payload.title || "")}
                            onChange={(e) =>
                              onUpdateDraftPayload(
                                proposal.id,
                                "title",
                                e.target.value,
                              )
                            }
                            className="h-8 text-xs"
                          />
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-[10px] text-zinc-400">
                              Penerima
                            </label>
                            <select
                              disabled={
                                !isEditable || draft.decision === "REJECTED"
                              }
                              value={String(draft.payload.user_id || "")}
                              onChange={(e) =>
                                onUpdateDraftPayload(
                                  proposal.id,
                                  "user_id",
                                  e.target.value,
                                )
                              }
                              className="h-8 w-full rounded-md border border-zinc-800 bg-zinc-950 px-2 text-xs text-zinc-100 disabled:opacity-60"
                            >
                              <option value="">Pilih penerima</option>
                              {users.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.username}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-[10px] text-zinc-400">
                              Jadwal
                            </label>
                            <div className="flex h-8 items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-950 px-2 font-mono text-[10px] text-zinc-300">
                              <Clock className="h-3 w-3 shrink-0 text-zinc-500" />
                              <span className="truncate">
                                {draft.payload.timeline_activity
                                  ? new Date(
                                      draft.payload.timeline_activity,
                                    ).toLocaleString("id-ID")
                                  : "Perlu jadwal"}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {proposal.action_type === "SEND_DISCORD_MESSAGE" && (
                      <div>
                        <label className="mb-1 block text-[10px] text-zinc-400">
                          Briefing Discord
                        </label>
                        <Textarea
                          rows={3}
                          disabled={!isEditable || draft.decision === "REJECTED"}
                          value={String(draft.payload.message || "")}
                          onChange={(e) =>
                            onUpdateDraftPayload(
                              proposal.id,
                              "message",
                              e.target.value,
                            )
                          }
                          className="text-xs"
                        />
                      </div>
                    )}

                    <div>
                      <label className="mb-1 block text-[10px] text-zinc-400">
                        Komentar Review
                      </label>
                      <Input
                        disabled={!isEditable}
                        placeholder="Catatan persetujuan atau alasan edit..."
                        value={draft.review_comment}
                        onChange={(e) =>
                          onUpdateProposalDraft(proposal.id, {
                            review_comment: e.target.value,
                          })
                        }
                        className="h-8 text-xs"
                      />
                    </div>

                    {(payloadModified || proposal.reviewed_at) && (
                      <div className="space-y-1 rounded-md border border-zinc-800 bg-zinc-950 p-2 text-[10px] text-zinc-400">
                        <div className="flex items-center gap-1.5 font-mono text-zinc-300">
                          <History className="h-3 w-3" />
                          Audit Trail
                          {proposal.reviewed_by?.username
                            ? ` • ${proposal.reviewed_by.username}`
                            : ""}
                        </div>
                        {payloadModified && proposal.original_payload && (
                          <div className="grid grid-cols-2 gap-1.5 pt-1 font-mono">
                            <div className="rounded border border-zinc-800 p-1.5">
                              <div className="text-zinc-500">Awal AI</div>
                              <div className="truncate text-zinc-300">
                                {String(proposal.original_payload.title || "-")}
                              </div>
                            </div>
                            <div className="rounded border border-zinc-800 p-1.5">
                              <div className="text-zinc-500">Revisi User</div>
                              <div className="truncate text-zinc-200">
                                {String(draft.payload.title || "-")}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </>
        )}

        {canvasTab === "decisions" && (
          <>
            {decisionsCount === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-500">
                Belum ada keputusan final pada sesi rapat ini.
              </p>
            ) : (
              selectedRun.decisions?.map((dec) => {
                const badge =
                  DECISION_BADGE[dec.decision] || DECISION_BADGE.PENDING;
                return (
                  <div
                    key={dec.id}
                    className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-900/50 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-xs font-semibold text-zinc-100">
                        {dec.title}
                      </h4>
                      <Badge
                        variant="outline"
                        className={`shrink-0 text-[10px] ${badge.cls}`}
                      >
                        {badge.label}
                      </Badge>
                    </div>
                    <p className="text-[11px] leading-relaxed text-zinc-400">
                      {dec.summary}
                    </p>
                    {dec.transcript_quote && (
                      <div className="rounded border-l-2 border-emerald-700 bg-zinc-950 px-2.5 py-1.5 text-[11px] text-zinc-300">
                        <div className="mb-0.5 flex items-center gap-1 font-mono text-[10px] text-zinc-500">
                          <Quote className="h-3 w-3" />
                          Bukti {dec.speaker_name ? `• ${dec.speaker_name}` : ""}
                        </div>
                        <p className="italic">
                          &ldquo;{dec.transcript_quote}&rdquo;
                        </p>
                      </div>
                    )}
                    {canApprove && (
                      <div className="space-y-1.5 pt-1">
                        <Input
                          placeholder="Catatan keputusan..."
                          value={decisionComments[dec.id] || ""}
                          onChange={(e) =>
                            onDecisionCommentChange(dec.id, e.target.value)
                          }
                          className="h-8 text-xs"
                        />
                        <div className="flex gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => onReviewDecision(dec, "APPROVED")}
                            className="h-7 flex-1 border-emerald-800 text-[11px] text-emerald-300 hover:bg-emerald-950/50"
                          >
                            Approve
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => onReviewDecision(dec, "REJECTED")}
                            className="h-7 flex-1 border-red-900 text-[11px] text-red-300 hover:bg-red-950/40"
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
          </>
        )}

        {canvasTab === "issues" && (
          <>
            {issuesCount === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-500">
                Tidak ada isu menggantung pada rapat ini.
              </p>
            ) : (
              selectedRun.issues?.map((iss) => (
                <div
                  key={iss.id}
                  className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-900/50 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-xs font-semibold text-zinc-100">
                      {iss.topic}
                    </h4>
                    <Badge
                      variant="outline"
                      className={`shrink-0 text-[10px] ${
                        iss.is_resolved
                          ? "border-emerald-800 bg-emerald-950/40 text-emerald-300"
                          : "border-amber-800 bg-amber-950/50 text-amber-300"
                      }`}
                    >
                      {iss.is_resolved ? "Selesai" : "Belum Sepakat"}
                    </Badge>
                  </div>
                  <p className="text-[11px] leading-relaxed text-zinc-400">
                    {iss.question}
                  </p>
                  {iss.transcript_quote && (
                    <div className="rounded border-l-2 border-amber-700 bg-zinc-950 px-2.5 py-1.5 text-[11px] text-zinc-300">
                      <div className="mb-0.5 flex items-center gap-1 font-mono text-[10px] text-zinc-500">
                        <Quote className="h-3 w-3" />
                        Bukti {iss.speaker_name ? `• ${iss.speaker_name}` : ""}
                      </div>
                      <p className="italic">
                        &ldquo;{iss.transcript_quote}&rdquo;
                      </p>
                    </div>
                  )}
                  {canApprove && (
                    <div className="flex gap-1.5 pt-1">
                      <Input
                        placeholder="Catatan resolusi..."
                        value={issueNotes[iss.id] || ""}
                        onChange={(e) =>
                          onIssueNoteChange(iss.id, e.target.value)
                        }
                        className="h-8 text-xs"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onResolveIssue(iss, !iss.is_resolved)}
                        className="h-8 shrink-0 border-zinc-700 text-[11px] text-zinc-200"
                      >
                        {iss.is_resolved ? "Buka" : "Selesaikan"}
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </>
        )}
      </div>

      {/* Footer Sticky Eksekusi HITL */}
      {selectedRun.status === "PENDING_APPROVAL" && (
        <div className="border-t border-zinc-800 bg-zinc-950 p-3">
          {!canApprove ? (
            <p className="text-[11px] text-amber-300">
              Hanya Admin atau Project Manager yang dapat mengeksekusi aksi agen.
            </p>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isExecuting}
                onClick={() => onExecuteRun(true)}
                className="h-8 border-red-900/70 text-[11px] text-red-300 hover:bg-red-950/40"
              >
                Tolak Semua
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={isExecuting}
                onClick={() => onExecuteRun(false)}
                className="h-8 flex-1 gap-1.5 bg-zinc-50 text-[11px] font-medium text-zinc-950 hover:bg-zinc-200"
              >
                <Send className="h-3.5 w-3.5" />
                {isExecuting ? "Mengeksekusi..." : "Setujui & Jalankan"}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
