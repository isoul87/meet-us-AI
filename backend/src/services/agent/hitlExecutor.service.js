/** @format */

const { prisma } = require("../../config/database");
const { NotFoundError, ValidationError } = require("../../utils/errors.util");
const {
  dispatchNotifications,
} = require("../notification/notificationDispatcher.service");

const runInclude = {
  triggered_by: {
    select: { id: true, username: true, full_name: true, email: true },
  },
  meetwise: {
    select: { id: true, name_document: true },
  },
  decisions: {
    orderBy: { created_at: "asc" },
    include: {
      reviewed_by: {
        select: { id: true, username: true, full_name: true },
      },
    },
  },
  issues: {
    orderBy: { created_at: "asc" },
    include: {
      resolved_by: {
        select: { id: true, username: true, full_name: true },
      },
    },
  },
  proposals: {
    orderBy: { created_at: "asc" },
    include: {
      reviewed_by: {
        select: { id: true, username: true, full_name: true },
      },
    },
  },
};

const listAgentRuns = async ({ status = null, page = 1, limit = 20 }) => {
  const skip = (page - 1) * limit;
  const where = status ? { status } : {};

  const [runs, total] = await Promise.all([
    prisma.agentRun.findMany({
      where,
      skip,
      take: limit,
      include: runInclude,
      orderBy: { created_at: "desc" },
    }),
    prisma.agentRun.count({ where }),
  ]);

  return { runs, total };
};

const getAgentRunById = async (id) => {
  const run = await prisma.agentRun.findUnique({
    where: { id },
    include: runInclude,
  });
  if (!run) throw new NotFoundError("AgentRun");
  return run;
};

const updateDecisionItem = async ({
  decisionId,
  decision,
  title,
  summary,
  review_comment,
  reviewerId,
}) => {
  const existing = await prisma.meetingDecision.findUnique({
    where: { id: decisionId },
  });
  if (!existing) throw new NotFoundError("MeetingDecision");

  const valid = new Set(["PENDING", "APPROVED", "EDITED", "NEEDS_CLARIFICATION", "REJECTED"]);
  const nextDecision = decision && valid.has(decision) ? decision : existing.decision;

  return prisma.meetingDecision.update({
    where: { id: decisionId },
    data: {
      ...(typeof title === "string" && title.trim() ? { title: title.trim().slice(0, 255) } : {}),
      ...(typeof summary === "string" && summary.trim() ? { summary: summary.trim() } : {}),
      decision: nextDecision,
      review_comment: review_comment !== undefined ? review_comment : existing.review_comment,
      reviewed_by_id: reviewerId,
      reviewed_at: new Date(),
    },
    include: {
      reviewed_by: { select: { id: true, username: true, full_name: true } },
    },
  });
};

const resolveIssueItem = async ({
  issueId,
  is_resolved,
  resolution_note,
  resolverId,
}) => {
  const existing = await prisma.unresolvedIssue.findUnique({
    where: { id: issueId },
  });
  if (!existing) throw new NotFoundError("UnresolvedIssue");

  const resolvedState = typeof is_resolved === "boolean" ? is_resolved : true;

  return prisma.unresolvedIssue.update({
    where: { id: issueId },
    data: {
      is_resolved: resolvedState,
      resolution_note: resolution_note !== undefined ? resolution_note : existing.resolution_note,
      resolved_by_id: resolvedState ? resolverId : null,
      resolved_at: resolvedState ? new Date() : null,
    },
    include: {
      resolved_by: { select: { id: true, username: true, full_name: true } },
    },
  });
};

const updateProposalItem = async ({
  proposalId,
  payload,
  decision,
  review_comment,
  clarification_note,
  reviewerId,
}) => {
  const existing = await prisma.agentActionProposal.findUnique({
    where: { id: proposalId },
  });
  if (!existing) throw new NotFoundError("AgentActionProposal");

  const nextPayload =
    payload && typeof payload === "object"
      ? { ...existing.payload, ...payload }
      : existing.payload;

  const validDecisions = new Set([
    "PENDING",
    "APPROVED",
    "EDITED",
    "NEEDS_CLARIFICATION",
    "REJECTED",
  ]);
  const nextDecision =
    decision && validDecisions.has(decision)
      ? decision
      : payload
        ? "EDITED"
        : existing.decision;

  const nextClarificationNote =
    nextDecision === "NEEDS_CLARIFICATION"
      ? clarification_note || existing.clarification_note || "Mohon lengkapi informasi yang kurang jelas."
      : nextDecision === "APPROVED" || nextDecision === "EDITED"
        ? null
        : existing.clarification_note;

  return prisma.agentActionProposal.update({
    where: { id: proposalId },
    data: {
      original_payload: existing.original_payload || existing.payload,
      payload: nextPayload,
      decision: nextDecision,
      review_comment: review_comment !== undefined ? review_comment : existing.review_comment,
      clarification_note: nextClarificationNote,
      reviewed_by_id: reviewerId,
      reviewed_at: new Date(),
    },
    include: {
      reviewed_by: { select: { id: true, username: true, full_name: true } },
    },
  });
};

const hasPayloadChanged = (before, after) =>
  JSON.stringify(before || {}) !== JSON.stringify(after || {});

const executeAgentRun = async ({ agentRunId, reviewerId, decisions = [] }) => {
  const run = await getAgentRunById(agentRunId);

  if (run.status === "EXECUTED") {
    throw new ValidationError("Sesi agen ini sudah dieksekusi sebelumnya.");
  }

  const decisionMap = new Map();
  for (const entry of decisions) {
    if (entry?.proposalId) {
      decisionMap.set(entry.proposalId, entry);
    }
  }

  for (const proposal of run.proposals) {
    const override = decisionMap.get(proposal.id);
    const chosenDecision = override?.decision || proposal.decision;
    if (chosenDecision === "NEEDS_CLARIFICATION") {
      const merged = override?.payload
        ? { ...proposal.payload, ...override.payload }
        : proposal.payload;
      const missingPic =
        proposal.action_type === "CREATE_FOLLOW_UP" && !merged?.assignee_id;
      const missingDate =
        (proposal.action_type === "CREATE_FOLLOW_UP" && !merged?.due_date) ||
        (proposal.action_type === "SCHEDULE_REMINDER" && !merged?.timeline_activity);

      if (missingPic || missingDate) {
        throw new ValidationError(
          `Item "${merged?.title || proposal.tool_name}" masih berstatus Perlu Klarifikasi. Lengkapi PIC/tenggat lalu ubah ke Disetujui, atau pilih Tolak.`,
        );
      }
    }
  }

  const pendingNotifications = [];
  const createdFollowUpsByTitle = new Map();
  const createdFollowUps = [];
  const createdReminders = [];
  let approvedCount = 0;
  let rejectedCount = 0;

  await prisma.$transaction(async (tx) => {
    for (const proposal of run.proposals) {
      const override = decisionMap.get(proposal.id);
      const rawDecision =
        override?.decision ||
        (proposal.decision === "REJECTED" ? "REJECTED" : "APPROVED");
      const mergedPayload =
        override?.payload && typeof override.payload === "object"
          ? { ...proposal.payload, ...override.payload }
          : proposal.payload;
      const baseOriginal = proposal.original_payload || proposal.payload;

      if (rawDecision === "REJECTED") {
        rejectedCount += 1;
        await tx.agentActionProposal.update({
          where: { id: proposal.id },
          data: {
            original_payload: baseOriginal,
            decision: "REJECTED",
            review_comment:
              override?.review_comment !== undefined
                ? override.review_comment
                : proposal.review_comment,
            reviewed_by_id: reviewerId,
            reviewed_at: new Date(),
          },
        });
        continue;
      }

      if (rawDecision === "NEEDS_CLARIFICATION") {
        await tx.agentActionProposal.update({
          where: { id: proposal.id },
          data: {
            original_payload: baseOriginal,
            payload: mergedPayload,
            decision: "NEEDS_CLARIFICATION",
            clarification_note:
              override?.clarification_note ||
              proposal.clarification_note ||
              "Menunggu klarifikasi manusia.",
            review_comment:
              override?.review_comment !== undefined
                ? override.review_comment
                : proposal.review_comment,
            reviewed_by_id: reviewerId,
            reviewed_at: new Date(),
          },
        });
        continue;
      }

      approvedCount += 1;
      let executionResult = { executed: true };

      if (proposal.action_type === "CREATE_FOLLOW_UP") {
        let validAssigneeId = mergedPayload.assignee_id || null;
        if (validAssigneeId) {
          const assigneeExists = await tx.user.findFirst({
            where: { id: String(validAssigneeId), deleted_at: null },
            select: { id: true },
          });
          if (!assigneeExists) validAssigneeId = null;
        }

        const dueDate = mergedPayload.due_date ? new Date(mergedPayload.due_date) : null;
        const validDueDate = dueDate && !Number.isNaN(dueDate.getTime()) ? dueDate : null;
        const taskTitles = Array.isArray(mergedPayload.tasks)
          ? mergedPayload.tasks.map((t) => String(t || "").trim()).filter(Boolean)
          : [];

        const depTitle = mergedPayload.depends_on_title
          ? String(mergedPayload.depends_on_title).trim()
          : "";
        const blockedByFollowUp = depTitle
          ? createdFollowUpsByTitle.get(depTitle.toLowerCase()) || null
          : null;

        const followUp = await tx.followUp.create({
          data: {
            title: String(mergedPayload.title || "Tindak lanjut rapat").slice(0, 255),
            meeting_title: String(
              mergedPayload.meeting_title || run.meeting_title,
            ).slice(0, 255),
            description: mergedPayload.description
              ? String(mergedPayload.description).slice(0, 5000)
              : null,
            priority: ["HIGH", "MEDIUM", "LOW"].includes(mergedPayload.priority)
              ? mergedPayload.priority
              : "MEDIUM",
            status: "TODO",
            due_date: validDueDate,
            assignee_id: validAssigneeId,
            created_by_id: reviewerId,
            blocked_by_id: blockedByFollowUp?.id || null,
            ...(taskTitles.length > 0 && {
              tasks: {
                create: taskTitles.map((taskTitle) => ({
                  title: taskTitle.slice(0, 255),
                })),
              },
            }),
          },
          include: { tasks: true },
        });

        createdFollowUps.push(followUp);
        createdFollowUpsByTitle.set(followUp.title.toLowerCase(), followUp);
        executionResult = {
          followUpId: followUp.id,
          tasksCreated: followUp.tasks.length,
          blockedById: followUp.blocked_by_id,
        };

        if (validAssigneeId) {
          pendingNotifications.push({
            userId: validAssigneeId,
            title: `Tugas Baru Disetujui: ${followUp.title}`,
            message: `Follow-up dari "${run.meeting_title}" telah ditetapkan kepada Anda.`,
            type: "MEETING_ENDED",
            sendDiscord: false,
          });
        }
      } else if (proposal.action_type === "CREATE_TASK") {
        const targetFollowUpId = mergedPayload.follow_up_id || createdFollowUps[0]?.id;
        if (targetFollowUpId) {
          const task = await tx.task.create({
            data: {
              follow_up_id: targetFollowUpId,
              title: String(mergedPayload.title || "Tugas rapat").slice(0, 255),
            },
          });
          executionResult = { taskId: task.id };
        } else {
          executionResult = { skipped: true, reason: "Tidak ada FollowUp induk" };
        }
      } else if (proposal.action_type === "SCHEDULE_REMINDER") {
        let targetUserId = mergedPayload.user_id || reviewerId;
        const userExists = await tx.user.findFirst({
          where: { id: String(targetUserId), deleted_at: null },
          select: { id: true },
        });
        if (!userExists) targetUserId = reviewerId;

        const parsedTime = new Date(mergedPayload.timeline_activity || Date.now() + 86400000);
        const validTime = !Number.isNaN(parsedTime.getTime())
          ? parsedTime
          : new Date(Date.now() + 86400000);

        const reminder = await tx.reminder.create({
          data: {
            title: String(mergedPayload.title || `Reminder: ${run.meeting_title}`).slice(0, 255),
            timeline_activity: validTime,
            type: ["KICK_OFF", "DEADLINE", "FOLLOW_UP", "CUSTOM"].includes(mergedPayload.type)
              ? mergedPayload.type
              : "FOLLOW_UP",
            user_id: targetUserId,
          },
        });
        createdReminders.push(reminder);
        executionResult = { reminderId: reminder.id };
      } else if (proposal.action_type === "SEND_DISCORD_MESSAGE") {
        pendingNotifications.push({
          userId: reviewerId,
          title: String(mergedPayload.title || `Ringkasan: ${run.meeting_title}`).slice(0, 240),
          message: String(mergedPayload.message || "Tindak lanjut rapat telah disetujui.").slice(0, 255),
          type: "MEETING_ENDED",
          sendDiscord: true,
        });
        executionResult = { queuedDiscord: true };
      }

      const persistedDecision = hasPayloadChanged(baseOriginal, mergedPayload)
        ? "EDITED"
        : "APPROVED";

      await tx.agentActionProposal.update({
        where: { id: proposal.id },
        data: {
          original_payload: baseOriginal,
          payload: mergedPayload,
          decision: persistedDecision,
          clarification_note: null,
          review_comment:
            override?.review_comment !== undefined
              ? override.review_comment
              : proposal.review_comment,
          is_executed: true,
          executed_at: new Date(),
          reviewed_by_id: reviewerId,
          reviewed_at: new Date(),
          execution_result: executionResult,
        },
      });
    }

    const nextRunStatus =
      approvedCount === 0
        ? "REJECTED"
        : rejectedCount > 0
          ? "PARTIALLY_APPROVED"
          : "EXECUTED";

    await tx.agentRun.update({
      where: { id: run.id },
      data: {
        status: nextRunStatus,
        executed_at: new Date(),
      },
    });
  });

  for (const notif of pendingNotifications) {
    dispatchNotifications({
      title: notif.title,
      message: notif.message,
      type: notif.type,
      userIds: [notif.userId],
      sendDiscord: notif.sendDiscord,
    }).catch((err) => {
      console.warn("[HITL Notification] Warning:", err.message);
    });
  }

  const updatedRun = await getAgentRunById(run.id);

  return {
    agentRun: updatedRun,
    summary: {
      approvedCount,
      rejectedCount,
      followUpsCreated: createdFollowUps.length,
      remindersCreated: createdReminders.length,
    },
  };
};

module.exports = {
  listAgentRuns,
  getAgentRunById,
  updateDecisionItem,
  resolveIssueItem,
  updateProposalItem,
  executeAgentRun,
};
