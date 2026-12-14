/**
 * Shared stage <-> completion/publishing sync.
 *
 * Managers mark a task's workflow `stage` from My Works
 * (Posted / In Process / Design Is Ready / VDO NOT RCVD / Delayed).
 * `Posted` is the terminal stage: the post is live, so the task must
 * also become Completed (workStatus=approved) and Published
 * (status=published) — otherwise the Workspace "Completed" KPI,
 * the task card badges, and the Dashboard "Published Posts" card
 * (which aggregate workStatus/status) never reflect it.
 */
const isPostedStage = (stage) =>
  typeof stage === 'string' && stage.trim().toLowerCase() === 'posted';

const normalizeStage = (stage) =>
  typeof stage === 'string' ? stage.trim() : stage;

/** Effective workStatus, treating a Posted stage as approved/completed. */
const getEffectiveWorkStatus = (post) => {
  if (!post) return 'pending';
  if (isPostedStage(post.stage)) return 'approved';
  return post.workStatus || 'pending';
};

/**
 * Mutate `target` (Mongoose doc or plain object) so its completion /
 * publishing fields stay in sync with `newStage`.
 *
 * - newStage === 'Posted'  -> approved + completed + published (+publishedAt)
 * - was 'Posted', now other -> revert the fields Posted had set
 *   (unless the caller explicitly changed that field in the same request)
 *
 * `explicit` marks fields the caller changed alongside the stage, e.g.
 * { workStatus: true, status: true } — those win over the revert.
 * Returns true when the task transitioned into Posted.
 */
const applyStageCompletionSync = (
  target,
  newStage,
  { prevStage, now = new Date(), explicit = {} } = {}
) => {
  const stage = normalizeStage(newStage ?? target.stage);
  const wasPosted = isPostedStage(prevStage ?? target.stage);
  const becamePosted = isPostedStage(stage) && !wasPosted;

  target.stage = stage;

  if (isPostedStage(stage)) {
    target.workStatus = 'approved';
    target.executionStatus = 'completed';
    target.taskApprovalStatus = 'approved';
    target.status = 'published';
    target.publishingStatus = 'published';
    if (!target.publishedAt) target.publishedAt = now;
    return becamePosted;
  }

  if (wasPosted) {
    const inProgressStage = /in process|design is ready/i.test(stage || '');

    if (!explicit.workStatus && target.workStatus === 'approved') {
      target.workStatus = inProgressStage ? 'in_progress' : 'pending';
    }
    if (!explicit.executionStatus) {
      target.executionStatus =
        target.workStatus === 'approved'
          ? 'completed'
          : target.workStatus === 'in_progress'
            ? 'in_progress'
            : 'pending';
    }
    if (
      !explicit.taskApprovalStatus &&
      target.taskApprovalStatus === 'approved' &&
      target.workStatus !== 'approved'
    ) {
      target.taskApprovalStatus = 'not_submitted';
    }
    if (!explicit.status && target.status === 'published') {
      target.status = 'draft';
      target.publishingStatus = 'draft';
      target.publishedAt = null;
    }
  }

  return false;
};

module.exports = {
  isPostedStage,
  normalizeStage,
  getEffectiveWorkStatus,
  applyStageCompletionSync,
};
