-- CreateEnum
CREATE TYPE "AgentRunStatus" AS ENUM ('ANALYZING', 'PENDING_APPROVAL', 'PARTIALLY_APPROVED', 'EXECUTED', 'REJECTED', 'FAILED');

-- CreateEnum
CREATE TYPE "AgentActionType" AS ENUM ('CREATE_FOLLOW_UP', 'CREATE_TASK', 'SCHEDULE_REMINDER', 'SEND_DISCORD_MESSAGE');

-- CreateEnum
CREATE TYPE "ProposalDecision" AS ENUM ('PENDING', 'APPROVED', 'EDITED', 'REJECTED');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "discord_id" VARCHAR(64),
ADD COLUMN     "full_name" VARCHAR(128),
ADD COLUMN     "nickname" VARCHAR(64);

-- CreateTable
CREATE TABLE "agent_runs" (
    "id" TEXT NOT NULL,
    "meetwise_id" TEXT,
    "triggered_by_id" TEXT NOT NULL,
    "meeting_title" VARCHAR(255) NOT NULL,
    "source_type" VARCHAR(32) NOT NULL DEFAULT 'MEETING',
    "model_used" VARCHAR(64) NOT NULL,
    "reasoning_trace" JSONB NOT NULL,
    "status" "AgentRunStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "executed_at" TIMESTAMP(3),

    CONSTRAINT "agent_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_action_proposals" (
    "id" TEXT NOT NULL,
    "agent_run_id" TEXT NOT NULL,
    "action_type" "AgentActionType" NOT NULL,
    "tool_name" VARCHAR(64) NOT NULL,
    "payload" JSONB NOT NULL,
    "confidence_score" DOUBLE PRECISION NOT NULL DEFAULT 0.8,
    "rationale" TEXT NOT NULL,
    "decision" "ProposalDecision" NOT NULL DEFAULT 'PENDING',
    "reviewed_by_id" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "execution_result" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agent_action_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "agent_runs_status_created_at_idx" ON "agent_runs"("status", "created_at");

-- CreateIndex
CREATE INDEX "agent_action_proposals_agent_run_id_decision_idx" ON "agent_action_proposals"("agent_run_id", "decision");

-- AddForeignKey
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_meetwise_id_fkey" FOREIGN KEY ("meetwise_id") REFERENCES "meetwise_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_triggered_by_id_fkey" FOREIGN KEY ("triggered_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_action_proposals" ADD CONSTRAINT "agent_action_proposals_agent_run_id_fkey" FOREIGN KEY ("agent_run_id") REFERENCES "agent_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_action_proposals" ADD CONSTRAINT "agent_action_proposals_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
