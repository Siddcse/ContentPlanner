const jwt = require('jsonwebtoken');
const User = require('../models/User');

/**
 * Protect routes – verifies JWT from cookie or Authorization header.
 */
const protect = async (req, res, next) => {
  let token;

  // 1. Check cookie
  if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  }
  // 2. Fallback to Authorization header
  else if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      error: 'Not authorized to access this route',
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(decoded.id).select('+passwordChangedAt');

    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'User no longer exists',
      });
    }

    if (req.user.status === 'inactive') {
      return res.status(401).json({
        success: false,
        error: 'User account is inactive',
      });
    }

    if (
      req.user.passwordChangedAt &&
      decoded.iat &&
      decoded.iat * 1000 < new Date(req.user.passwordChangedAt).getTime()
    ) {
      return res.status(401).json({
        success: false,
        error: 'Password was recently changed. Please log in again.',
      });
    }

    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      error: 'Not authorized to access this route',
    });
  }
};

/**
 * Authorize by role – must be used after protect.
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: `Role '${req.user.role}' is not authorized to access this route`,
      });
    }
    next();
  };
};

module.exports = { protect, authorize };
