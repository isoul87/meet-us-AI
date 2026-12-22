/** @format */

const { prisma } = require("../../config/database");

const getEconomicImpactMetrics = async () => {
  const [
    meetingsProcessed,
    agentRunsTotal,
    pendingApprovalCount,
    executedRunsCount,
    totalProposals,
    approvedProposals,
    rejectedProposals,
    followUpsTotal,
    followUpsDone,
    tasksTotal,
    tasksCompleted,
    remindersTotal,
  ] = await Promise.all([
    prisma.meetWise.count({ where: { is_deleted: false } }),
    prisma.agentRun.count(),
    prisma.agentRun.count({ where: { status: "PENDING_APPROVAL" } }),
    prisma.agentRun.count({
      where: { status: { in: ["EXECUTED", "PARTIALLY_APPROVED"] } },
    }),
    prisma.agentActionProposal.count(),
    prisma.agentActionProposal.count({
      where: { decision: { in: ["APPROVED", "EDITED"] } },
    }),
    prisma.agentActionProposal.count({ where: { decision: "REJECTED" } }),
    prisma.followUp.count({ where: { is_deleted: false } }),
    prisma.followUp.count({ where: { is_deleted: false, status: "DONE" } }),
    prisma.task.count({ where: { is_deleted: false } }),
    prisma.task.count({ where: { is_deleted: false, is_completed: true } }),
    prisma.reminder.count({ where: { is_deleted: false } }),
  ]);

  const decidedProposals = approvedProposals + rejectedProposals;
  const approvalRatePercent =
    decidedProposals > 0
      ? Math.round((approvedProposals / decidedProposals) * 100)
      : 0;

  const estimatedMinutesSaved =
    meetingsProcessed * 25 + followUpsTotal * 12 + remindersTotal * 5;
  const estimatedHoursSaved = Number((estimatedMinutesSaved / 60).toFixed(1));
  const hourlyRateIdr = Number(process.env.AGENT_HOURLY_RATE_IDR) || 75000;
  const estimatedCostSavingsIdr = Math.round(estimatedHoursSaved * hourlyRateIdr);

  return {
    meetingsProcessed,
    agentRunsTotal,
    pendingApprovalCount,
    executedRunsCount,
    totalProposals,
    approvedProposals,
    rejectedProposals,
    approvalRatePercent,
    followUpsTotal,
    followUpsDone,
    tasksTotal,
    tasksCompleted,
    remindersTotal,
    estimatedMinutesSaved,
    estimatedHoursSaved,
    hourlyRateIdr,
    estimatedCostSavingsIdr,
  };
};

module.exports = { getEconomicImpactMetrics };
