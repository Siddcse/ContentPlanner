const jwt = require('jsonwebtoken');

/**
 * Create a JWT, set it as an HTTP-only cookie, and send the response.
 */
const sendToken = (user, statusCode, res) => {
  const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || '7d',
  });

  const cookieExpireDays = parseInt(process.env.COOKIE_EXPIRE, 10) || 7;

  const isProd = process.env.NODE_ENV === 'production';
  const options = {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: cookieExpireDays * 24 * 60 * 60 * 1000,
  };

  res.status(statusCode).cookie('token', token, options).json({
    success: true,
    token,
    user: {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      agencyId: user.agencyId,
      avatar: user.avatar,
    },
  });
};

module.exports = sendToken;
