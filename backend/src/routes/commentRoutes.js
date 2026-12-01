const express = require('express');
const router = express.Router({ mergeParams: true });

const commentController = require('../controllers/commentController');
const { protect } = require('../middleware/auth');
const { ensureAgencyAccess } = require('../middleware/agencyAccess');

// All comment routes require authentication and agency access
router.use(protect, ensureAgencyAccess);

// Routes are relative to /api/posts/:postId/comments (mergeParams gives access to :postId)
router
  .route('/')
  .get(commentController.getComments)
  .post(commentController.createComment);

module.exports = router;
