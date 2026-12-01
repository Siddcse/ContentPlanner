const { validationResult } = require('express-validator');

/**
 * Middleware factory – runs an array of express-validator checks,
 * then returns 400 with collected errors or calls next().
 */
const validate = (validations) => {
  return async (req, res, next) => {
    // Run all validations
    await Promise.all(validations.map((validation) => validation.run(req)));

    const errors = validationResult(req);

    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array(),
      });
    }

    next();
  };
};

module.exports = { validate };
