import React from "react";
import type { ProposalDecisionDto } from "@/services/api";

export interface ProposalDraftState {
  decision: ProposalDecisionDto;
  payload: Record<string, any>;
  review_comment: string;
  clarification_note: string;
}

export const ACTION_LABEL: Record<string, string> = {
  CREATE_FOLLOW_UP: "Follow-up & Sub-task",
  CREATE_TASK: "Sub-task Tambahan",
  SCHEDULE_REMINDER: "Jadwal Pengingat",
  SEND_DISCORD_MESSAGE: "Briefing Discord",
};

export const RUN_STATUS_STYLE: Record<string, string> = {
  PENDING_APPROVAL: "border-amber-800 bg-amber-950/50 text-amber-300",
  EXECUTED: "border-emerald-800 bg-emerald-950/40 text-emerald-300",
  PARTIALLY_APPROVED: "border-sky-800 bg-sky-950/40 text-sky-300",
  REJECTED: "border-red-900 bg-red-950/40 text-red-300",
  ANALYZING: "border-zinc-700 bg-zinc-900 text-zinc-300",
  FAILED: "border-red-900 bg-red-950/40 text-red-300",
};

export const RUN_STATUS_TEXT: Record<string, string> = {
  PENDING_APPROVAL: "Menunggu Persetujuan",
  EXECUTED: "Dieksekusi",
  PARTIALLY_APPROVED: "Sebagian Disetujui",
  REJECTED: "Ditolak",
  ANALYZING: "Menganalisis",
  FAILED: "Gagal",
};

export const DECISION_BADGE: Record<string, { label: string; cls: string }> = {
  PENDING: { label: "Menunggu", cls: "border-zinc-700 text-zinc-300" },
  APPROVED: {
    label: "Disetujui",
    cls: "border-emerald-800 bg-emerald-950/40 text-emerald-300",
  },
  EDITED: {
    label: "Diedit & Disetujui",
    cls: "border-sky-800 bg-sky-950/40 text-sky-300",
  },
  NEEDS_CLARIFICATION: {
    label: "Perlu Klarifikasi",
    cls: "border-amber-800 bg-amber-950/50 text-amber-300",
  },
  REJECTED: {
    label: "Ditolak",
    cls: "border-red-900 bg-red-950/40 text-red-300",
  },
};

export const formatConfidence = (score: number) =>
  `${Math.round((score || 0) * 100)}%`;

export const toDateInput = (iso: unknown) => {
  if (!iso || typeof iso !== "string") return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
};

export const isDifferent = (a: unknown, b: unknown) =>
  JSON.stringify(a ?? null) !== JSON.stringify(b ?? null);

export const renderInlineMarkdown = (text: string): React.ReactNode[] => {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return React.createElement(
        "strong",
        { key: index, className: "font-semibold text-zinc-100" },
        part.slice(2, -2),
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return React.createElement(
        "code",
        {
          key: index,
          className:
            "rounded bg-zinc-800 px-1 py-0.5 font-mono text-[10px] text-zinc-200",
        },
        part.slice(1, -1),
      );
    }
    return React.createElement(React.Fragment, { key: index }, part);
  });
};
