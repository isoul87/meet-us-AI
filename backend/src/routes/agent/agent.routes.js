/** @format */

const express = require("express");
const router = express.Router();
const agentController = require("../../controllers/agent/agent.controller");
const { requireWorkspaceManager } = require("../../middleware/requireWorkspaceManager.middleware");

router.get("/scenarios", agentController.listScenarios);
router.get("/metrics", agentController.getMetrics);
router.get("/runs", agentController.listRuns);
router.get("/runs/:id", agentController.getRunDetail);

router.post("/simulate", agentController.simulateMeetingAgent);
router.post("/analyze-document/:documentId", agentController.analyzeDocument);
router.patch("/decisions/:decisionId", requireWorkspaceManager, agentController.reviewDecision);
router.patch("/issues/:issueId", requireWorkspaceManager, agentController.resolveIssue);
router.patch("/proposals/:proposalId", requireWorkspaceManager, agentController.updateProposal);
router.post("/runs/:id/execute", requireWorkspaceManager, agentController.executeRun);

module.exports = router;
