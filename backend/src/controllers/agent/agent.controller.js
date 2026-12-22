/** @format */

const { asyncHandler } = require("../../middleware/asyncHandler.middleware");
const { sendSuccess, sendPaginated } = require("../../utils/response.util");
const {
  getDemoScenarios,
  runPostMeetingAgent,
  runScenarioSimulation,
} = require("../../services/agent/meetingAgent.service");
const {
  listAgentRuns,
  getAgentRunById,
  updateDecisionItem,
  resolveIssueItem,
  updateProposalItem,
  executeAgentRun,
} = require("../../services/agent/hitlExecutor.service");
const { getEconomicImpactMetrics } = require("../../services/agent/metrics.service");
const meetwiseService = require("../../services/meetwise/meetwise.service");

const listScenarios = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    data: getDemoScenarios(),
    message: "Daftar skenario demo berhasil dimuat",
  });
});

const getMetrics = asyncHandler(async (req, res) => {
  const metrics = await getEconomicImpactMetrics();
  return sendSuccess(res, {
    data: metrics,
    message: "Metrik dampak ekonomi dan produktivitas berhasil dimuat",
  });
});

const listRuns = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 20;
  const status = req.query.status || null;

  const { runs, total } = await listAgentRuns({ status, page, limit });
  return sendPaginated(res, {
    data: runs,
    total,
    page,
    limit,
    message: "Daftar eksekusi agen berhasil dimuat",
  });
});

const getRunDetail = asyncHandler(async (req, res) => {
  const run = await getAgentRunById(req.params.id);
  return sendSuccess(res, {
    data: run,
    message: "Detail eksekusi agen berhasil dimuat",
  });
});

const simulateMeetingAgent = asyncHandler(async (req, res) => {
  const { scenarioId, customTranscript, meetingTitle } = req.body || {};
  const result = await runScenarioSimulation({
    scenarioId,
    customTranscript,
    meetingTitle,
    triggeredById: req.user.id,
  });

  return sendSuccess(res, {
    data: result,
    statusCode: 201,
    message: "Simulasi agen rapat berhasil diproses dan menunggu persetujuan manusia",
  });
});

const analyzeDocument = asyncHandler(async (req, res) => {
  const doc = await meetwiseService.findDocumentById(req.params.documentId);
  const run = await runPostMeetingAgent({
    meetwiseId: doc.id,
    meetingTitle: doc.name_document,
    transcriptText: doc.text || doc.name_document,
    triggeredById: req.user.id,
    sourceType: "DOCUMENT",
  });

  return sendSuccess(res, {
    data: run,
    statusCode: 201,
    message: "Dokumen berhasil dianalisis oleh agen ke antrean persetujuan",
  });
});

const updateProposal = asyncHandler(async (req, res) => {
  const { payload, decision, review_comment, clarification_note } = req.body || {};
  const updated = await updateProposalItem({
    proposalId: req.params.proposalId,
    payload,
    decision,
    review_comment,
    clarification_note,
    reviewerId: req.user.id,
  });

  return sendSuccess(res, {
    data: updated,
    message: "Usulan aksi agen berhasil diperbarui",
  });
});

const reviewDecision = asyncHandler(async (req, res) => {
  const { decision, title, summary, review_comment } = req.body || {};
  const updated = await updateDecisionItem({
    decisionId: req.params.decisionId,
    decision,
    title,
    summary,
    review_comment,
    reviewerId: req.user.id,
  });

  return sendSuccess(res, {
    data: updated,
    message: "Keputusan rapat berhasil diperbarui",
  });
});

const resolveIssue = asyncHandler(async (req, res) => {
  const { is_resolved, resolution_note } = req.body || {};
  const updated = await resolveIssueItem({
    issueId: req.params.issueId,
    is_resolved,
    resolution_note,
    resolverId: req.user.id,
  });

  return sendSuccess(res, {
    data: updated,
    message: "Status isu terbuka berhasil diperbarui",
  });
});

const executeRun = asyncHandler(async (req, res) => {
  const { decisions } = req.body || {};
  const result = await executeAgentRun({
    agentRunId: req.params.id,
    reviewerId: req.user.id,
    decisions: Array.isArray(decisions) ? decisions : [],
  });

  return sendSuccess(res, {
    data: result,
    message: "Aksi yang disetujui berhasil dieksekusi ke workspace",
  });
});

module.exports = {
  listScenarios,
  getMetrics,
  listRuns,
  getRunDetail,
  simulateMeetingAgent,
  analyzeDocument,
  updateProposal,
  reviewDecision,
  resolveIssue,
  executeRun,
};
