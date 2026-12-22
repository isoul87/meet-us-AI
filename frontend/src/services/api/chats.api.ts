/** @format */

import { apiClient, FetchApiClient } from "./client";
import type {
  ApiResponse,
  ApiPaginatedResponse,
  ChatHistoryDto,
  ChatMessageDetailDto,
  CreateChatHistoryDto,
  AddChatMessageDto,
  PaginationParams,
} from "./types";
import type { AgentRunDto } from "./agent.api";

export interface ChatAskResponseDto {
  sessionId: string;
  reply: string;
  modelUsed: string;
  pendingProposal: AgentRunDto | null;
  contextSummary: {
    activeFollowUps: number;
    upcomingReminders: number;
    pendingAgentRuns: number;
  };
}

export interface ChatHistoryFilterParams extends PaginationParams {
  userId?: string | number;
}

export const createChatsApi = (client: FetchApiClient = apiClient) => ({
  /**
   * Get all chat histories
   * GET /api/v1/chats
   */
  getChatHistories: (
    params?: ChatHistoryFilterParams,
  ): Promise<ApiPaginatedResponse<ChatHistoryDto>> => {
    return client.get<ApiPaginatedResponse<ChatHistoryDto>>(
      "/api/v1/chats",
      params,
    );
  },

  /**
   * Get chat history detail by ID (including conversation messages)
   * GET /api/v1/chats/:id
   */
  getChatHistoryById: (
    id: string | number,
  ): Promise<ApiResponse<ChatHistoryDto>> => {
    return client.get<ApiResponse<ChatHistoryDto>>(`/api/v1/chats/${id}`);
  },

  /**
   * Create new chat history thread
   * POST /api/v1/chats
   */
  createChatHistory: (
    data: CreateChatHistoryDto,
  ): Promise<ApiResponse<ChatHistoryDto>> => {
    return client.post<ApiResponse<ChatHistoryDto>>("/api/v1/chats", data);
  },

  /**
   * Add message to chat history thread
   * POST /api/v1/chats/:id/messages
   */
  addChatMessage: (
    chatId: string | number,
    data: AddChatMessageDto,
  ): Promise<ApiResponse<ChatMessageDetailDto>> => {
    return client.post<ApiResponse<ChatMessageDetailDto>>(
      `/api/v1/chats/${chatId}/messages`,
      data,
    );
  },

  /**
   * Soft delete chat history
   * DELETE /api/v1/chats/:id
   */
  deleteChatHistory: (id: string | number): Promise<ApiResponse<null>> => {
    return client.delete<ApiResponse<null>>(`/api/v1/chats/${id}`);
  },

  askAgent: (data: {
    prompt: string;
    sessionId?: string | null;
  }): Promise<ApiResponse<ChatAskResponseDto>> => {
    return client.post<ApiResponse<ChatAskResponseDto>>(
      "/api/v1/chats/ask",
      data,
    );
  },
});

export const chatsApi = createChatsApi();
