/** @format */

import { apiClient, FetchApiClient } from "./client";
import type { ApiPaginatedResponse, ApiResponse } from "./types";

export interface DemoScenarioDto {
  id: string;
  title: string;
  category: string;
  meetingDateHint: string;
  transcript: string;
}

export interface AgentTraceStepDto {
  step: number;
  phase: "CONTEXT_SCAN" | "TOOL_CALL" | "DECOMPOSITION" | "HITL_HOLD" | string;
  title: string;
  detail: string;
  toolName?: string;
  toolInput?: Record<string, unknown>;
  toolOutput?: Record<string, unknown>;
  timestamp: string;
}

export type AgentRunStatusDto =
  | "ANALYZING"
  | "PENDING_APPROVAL"
  | "PARTIALLY_APPROVED"
  | "EXECUTED"
  | "REJECTED"
  | "FAILED";

export type AgentActionTypeDto =
  | "CREATE_FOLLOW_UP"
  | "CREATE_TASK"
  | "SCHEDULE_REMINDER"
  | "SEND_DISCORD_MESSAGE";

export type ProposalDecisionDto =
  | "PENDING"
  | "APPROVED"
  | "EDITED"
  | "NEEDS_CLARIFICATION"
  | "REJECTED";

export interface MeetingDecisionDto {
  id: string;
  agent_run_id: string;
  title: string;
  summary: string;
  transcript_quote: string | null;
  speaker_name: string | null;
  confidence_score: number;
  decision: ProposalDecisionDto;
  review_comment: string | null;
  reviewed_by_id: string | null;
  reviewed_at: string | null;
  reviewed_by?: {
    id: string;
    username: string;
    full_name: string | null;
  } | null;
}

export interface UnresolvedIssueDto {
  id: string;
  agent_run_id: string;
  topic: string;
  question: string;
  transcript_quote: string | null;
  speaker_name: string | null;
  is_resolved: boolean;
  resolution_note: string | null;
  resolved_by_id: string | null;
  resolved_at: string | null;
  resolved_by?: {
    id: string;
    username: string;
    full_name: string | null;
  } | null;
}

export interface AgentActionProposalDto {
  id: string;
  agent_run_id: string;
  action_type: AgentActionTypeDto;
  tool_name: string;
  original_payload: Record<string, any> | null;
  payload: Record<string, any>;
  transcript_quote: string | null;
  clarification_note: string | null;
  confidence_score: number;
  rationale: string;
  decision: ProposalDecisionDto;
  review_comment: string | null;
  is_executed: boolean;
  executed_at: string | null;
  reviewed_by_id: string | null;
  reviewed_at: string | null;
  execution_result: Record<string, unknown> | null;
  created_at: string;
  reviewed_by?: {
    id: string;
    username: string;
    full_name: string | null;
  } | null;
}

export interface AgentRunDto {
  id: string;
  meetwise_id: string | null;
  triggered_by_id: string;
  meeting_title: string;
  source_type: string;
  model_used: string;
  reasoning_trace: AgentTraceStepDto[];
  status: AgentRunStatusDto;
  created_at: string;
  executed_at: string | null;
  triggered_by?: {
    id: string;
    username: string;
    full_name: string | null;
    email: string;
  };
  meetwise?: {
    id: string;
    name_document: string;
  } | null;
  decisions: MeetingDecisionDto[];
  issues: UnresolvedIssueDto[];
  proposals: AgentActionProposalDto[];
}

export interface EconomicImpactMetricsDto {
  meetingsProcessed: number;
  agentRunsTotal: number;
  pendingApprovalCount: number;
  executedRunsCount: number;
  totalProposals: number;
  approvedProposals: number;
  rejectedProposals: number;
  approvalRatePercent: number;
  followUpsTotal: number;
  followUpsDone: number;
  tasksTotal: number;
  tasksCompleted: number;
  remindersTotal: number;
  estimatedMinutesSaved: number;
  estimatedHoursSaved: number;
  hourlyRateIdr: number;
  estimatedCostSavingsIdr: number;
}

export interface SimulateMeetingPayload {
  scenarioId?: string;
  customTranscript?: string;
  meetingTitle?: string;
}

export interface ProposalDecisionInput {
  proposalId: string;
  decision: ProposalDecisionDto;
  payload?: Record<string, any>;
  review_comment?: string;
  clarification_note?: string;
}

export const createAgentApi = (client: FetchApiClient = apiClient) => ({
  getScenarios: (): Promise<ApiResponse<DemoScenarioDto[]>> =>
    client.get<ApiResponse<DemoScenarioDto[]>>("/api/v1/agent/scenarios"),

  getMetrics: (): Promise<ApiResponse<EconomicImpactMetricsDto>> =>
    client.get<ApiResponse<EconomicImpactMetricsDto>>("/api/v1/agent/metrics"),

  getRuns: (params?: {
    status?: AgentRunStatusDto;
    page?: number;
    limit?: number;
  }): Promise<ApiPaginatedResponse<AgentRunDto>> =>
    client.get<ApiPaginatedResponse<AgentRunDto>>("/api/v1/agent/runs", params),

  getRunDetail: (id: string): Promise<ApiResponse<AgentRunDto>> =>
    client.get<ApiResponse<AgentRunDto>>(`/api/v1/agent/runs/${id}`),

  simulateMeeting: (
    data: SimulateMeetingPayload,
  ): Promise<ApiResponse<{ meetwise: unknown; agentRun: AgentRunDto }>> =>
    client.post<ApiResponse<{ meetwise: unknown; agentRun: AgentRunDto }>>(
      "/api/v1/agent/simulate",
      data,
    ),

  analyzeDocument: (documentId: string): Promise<ApiResponse<AgentRunDto>> =>
    client.post<ApiResponse<AgentRunDto>>(
      `/api/v1/agent/analyze-document/${documentId}`,
    ),

  reviewDecision: (
    decisionId: string,
    data: {
      decision?: ProposalDecisionDto;
      title?: string;
      summary?: string;
      review_comment?: string;
    },
  ): Promise<ApiResponse<MeetingDecisionDto>> =>
    client.patch<ApiResponse<MeetingDecisionDto>>(
      `/api/v1/agent/decisions/${decisionId}`,
      data,
    ),

  resolveIssue: (
    issueId: string,
    data: { is_resolved?: boolean; resolution_note?: string },
  ): Promise<ApiResponse<UnresolvedIssueDto>> =>
    client.patch<ApiResponse<UnresolvedIssueDto>>(
      `/api/v1/agent/issues/${issueId}`,
      data,
    ),

  updateProposal: (
    proposalId: string,
    data: {
      payload?: Record<string, any>;
      decision?: ProposalDecisionDto;
      review_comment?: string;
      clarification_note?: string;
    },
  ): Promise<ApiResponse<AgentActionProposalDto>> =>
    client.patch<ApiResponse<AgentActionProposalDto>>(
      `/api/v1/agent/proposals/${proposalId}`,
      data,
    ),

  executeRun: (
    agentRunId: string,
    decisions: ProposalDecisionInput[],
  ): Promise<
    ApiResponse<{
      agentRun: AgentRunDto;
      summary: {
        approvedCount: number;
        rejectedCount: number;
        followUpsCreated: number;
        remindersCreated: number;
      };
    }>
  > =>
    client.post(`/api/v1/agent/runs/${agentRunId}/execute`, { decisions }),
});

export const agentApi = createAgentApi();
