const { body } = require('express-validator');

const createClientValidator = [
  body('name').trim().notEmpty().withMessage('Client name is required'),
  body('email').isEmail().withMessage('Please provide a valid email'),
];

const updateClientValidator = [
  body('name')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Client name cannot be empty'),
  body('email')
    .optional()
    .isEmail()
    .withMessage('Please provide a valid email'),
];

module.exports = {
  createClientValidator,
  updateClientValidator,
};
