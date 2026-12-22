-- AlterEnum
ALTER TYPE "ProposalDecision" ADD VALUE 'NEEDS_CLARIFICATION';

-- AlterTable
ALTER TABLE "agent_action_proposals" ADD COLUMN     "clarification_note" TEXT,
ADD COLUMN     "executed_at" TIMESTAMP(3),
ADD COLUMN     "is_executed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "original_payload" JSONB,
ADD COLUMN     "review_comment" TEXT,
ADD COLUMN     "transcript_quote" TEXT;

-- AlterTable
ALTER TABLE "follow_ups" ADD COLUMN     "blocked_by_id" TEXT;

-- CreateTable
CREATE TABLE "meeting_decisions" (
    "id" TEXT NOT NULL,
    "agent_run_id" TEXT NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "summary" TEXT NOT NULL,
    "transcript_quote" TEXT,
    "speaker_name" VARCHAR(128),
    "confidence_score" DOUBLE PRECISION NOT NULL DEFAULT 0.85,
    "decision" "ProposalDecision" NOT NULL DEFAULT 'PENDING',
    "review_comment" TEXT,
    "reviewed_by_id" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "meeting_decisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unresolved_issues" (
    "id" TEXT NOT NULL,
    "agent_run_id" TEXT NOT NULL,
    "topic" VARCHAR(255) NOT NULL,
    "question" TEXT NOT NULL,
    "transcript_quote" TEXT,
    "speaker_name" VARCHAR(128),
    "is_resolved" BOOLEAN NOT NULL DEFAULT false,
    "resolution_note" TEXT,
    "resolved_by_id" TEXT,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "unresolved_issues_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "meeting_decisions_agent_run_id_decision_idx" ON "meeting_decisions"("agent_run_id", "decision");

-- CreateIndex
CREATE INDEX "unresolved_issues_agent_run_id_is_resolved_idx" ON "unresolved_issues"("agent_run_id", "is_resolved");

-- AddForeignKey
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_blocked_by_id_fkey" FOREIGN KEY ("blocked_by_id") REFERENCES "follow_ups"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_decisions" ADD CONSTRAINT "meeting_decisions_agent_run_id_fkey" FOREIGN KEY ("agent_run_id") REFERENCES "agent_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_decisions" ADD CONSTRAINT "meeting_decisions_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unresolved_issues" ADD CONSTRAINT "unresolved_issues_agent_run_id_fkey" FOREIGN KEY ("agent_run_id") REFERENCES "agent_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unresolved_issues" ADD CONSTRAINT "unresolved_issues_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
