const express = require('express');
const router = express.Router();

const postController = require('../controllers/postController');
const { protect, authorize } = require('../middleware/auth');
const { ensureAgencyAccess } = require('../middleware/agencyAccess');
const { validate } = require('../middleware/validate');
const {
  createPostValidator,
  updatePostValidator,
} = require('../validators/postValidators');

router.use(protect, ensureAgencyAccess);

router.post(
  '/bulk-delete',
  authorize('agency_admin', 'team_member'),
  postController.bulkDeletePosts
);

router.post(
  '/restore',
  authorize('agency_admin', 'team_member'),
  postController.restorePosts
);

router.post(
  '/permanent-delete',
  authorize('agency_admin', 'team_member'),
  postController.permanentDeletePosts
);

router
  .route('/')
  .get(postController.getPosts)
  .post(
    authorize('agency_admin', 'team_member'),
    validate(createPostValidator),
    postController.createPost
  );

router
  .route('/:id')
  .get(postController.getPost)
  .put(
    authorize('agency_admin', 'team_member'),
    validate(updatePostValidator),
    postController.updatePost
  )
  .delete(authorize('agency_admin', 'team_member'), postController.deletePost);

router.patch(
  '/:id/status',
  authorize('agency_admin', 'team_member'),
  postController.updatePostStatus
);

router.post(
  '/:id/submit-approval',
  authorize('agency_admin', 'team_member'),
  postController.submitForApproval
);

module.exports = router;
