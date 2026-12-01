const { body } = require('express-validator');

const postTypes = ['image', 'video', 'carousel', 'story', 'reel', 'text'];
const postStatuses = [
  'idea',
  'planned',
  'draft',
  'scheduled',
  'published',
  'cancelled',
  'pending_approval',
  'approved',
  'rejected',
  'revision_requested',
  'publishing',
  'failed',
];

const createPostValidator = [
  body('title').trim().notEmpty().withMessage('Content title is required'),
  body('clientId')
    .optional({ values: 'falsy' })
    .isMongoId()
    .withMessage('Client ID must be a valid Mongo ID'),
  body('postType')
    .optional()
    .isIn(postTypes)
    .withMessage(`Post type must be one of: ${postTypes.join(', ')}`),
  body('platforms')
    .isArray({ min: 1 })
    .withMessage('At least one social media platform is required'),
  body('status')
    .optional()
    .isIn(postStatuses)
    .withMessage(`Status must be one of: ${postStatuses.join(', ')}`),
  body('assignedTo')
    .optional({ values: 'falsy' })
    .isMongoId()
    .withMessage('Assigned team member must be a valid user ID'),
];

const updatePostValidator = [
  body('title')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Content title cannot be empty'),
  body('clientId')
    .optional({ values: 'falsy' })
    .isMongoId()
    .withMessage('Client ID must be a valid Mongo ID'),
  body('postType')
    .optional()
    .isIn(postTypes)
    .withMessage(`Post type must be one of: ${postTypes.join(', ')}`),
  body('platforms')
    .optional()
    .isArray({ min: 1 })
    .withMessage('At least one social media platform is required'),
  body('status')
    .optional()
    .isIn(postStatuses)
    .withMessage(`Status must be one of: ${postStatuses.join(', ')}`),
  body('assignedTo')
    .optional({ values: 'falsy' })
    .isMongoId()
    .withMessage('Assigned team member must be a valid user ID'),
];

module.exports = {
  createPostValidator,
  updatePostValidator,
};
