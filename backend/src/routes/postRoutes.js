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

const {
  ADMIN_ROLES,
  MANAGEMENT_ROLES,
  AGENCY_ROLES,
} = require('../constants/roles');

router.use(protect, ensureAgencyAccess);

router.post(
  '/bulk-delete',
  authorize(...MANAGEMENT_ROLES),
  postController.bulkDeletePosts
);

router.post(
  '/restore',
  authorize(...MANAGEMENT_ROLES),
  postController.restorePosts
);

router.post(
  '/permanent-delete',
  authorize(...ADMIN_ROLES),
  postController.permanentDeletePosts
);

router.post(
  '/bulk-reassign',
  authorize(...MANAGEMENT_ROLES),
  postController.bulkReassignPosts
);

router
  .route('/')
  .get(postController.getPosts)
  .post(
    authorize(...AGENCY_ROLES),
    validate(createPostValidator),
    postController.createPost
  );

router
  .route('/:id')
  .get(postController.getPost)
  .put(
    authorize(...AGENCY_ROLES),
    validate(updatePostValidator),
    postController.updatePost
  )
  .delete(authorize(...MANAGEMENT_ROLES), postController.deletePost);

router.patch(
  '/:id/status',
  authorize(...MANAGEMENT_ROLES),
  postController.updatePostStatus
);

router.post(
  '/:id/submit-approval',
  authorize(...MANAGEMENT_ROLES),
  postController.submitForApproval
);

module.exports = router;
