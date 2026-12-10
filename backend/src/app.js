require('dotenv').config();

const path = require('path');
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

// Middleware
const errorHandler = require('./middleware/errorHandler');

// Route files
const authRoutes = require('./routes/authRoutes');
const clientRoutes = require('./routes/clientRoutes');
const postRoutes = require('./routes/postRoutes');
const calendarRoutes = require('./routes/calendarRoutes');
const mediaRoutes = require('./routes/mediaRoutes');
const approvalRoutes = require('./routes/approvalRoutes');
const commentRoutes = require('./routes/commentRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const reportRoutes = require('./routes/reportRoutes');
const publishingRoutes = require('./routes/publishingRoutes');
const teamRoutes = require('./routes/teamRoutes');
const socialAccountRoutes = require('./routes/socialAccountRoutes');
const agencyRoutes = require('./routes/agencyRoutes');
const importRoutes = require('./routes/importRoutes');
const workRoutes = require('./routes/workRoutes');

const app = express();
app.set('trust proxy', 1);

// Security middleware
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: process.env.CLIENT_URL,
    credentials: true,
  })
);

// Rate limiter for API routes
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: process.env.NODE_ENV === 'production' ? 1000 : 5000,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests, please try again after 15 minutes',
  },
});
app.use('/api/', apiLimiter);

// Body parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// Serve local dev uploads when Cloudinary is not configured
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

// Mount routes
app.use('/api/auth', authRoutes);
app.use('/api/clients', clientRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/media', mediaRoutes);
app.use('/api/approvals', approvalRoutes);
app.use('/api/posts/:postId/comments', commentRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/publishing', publishingRoutes);
app.use('/api/team', teamRoutes);
app.use('/api/social-accounts', socialAccountRoutes);
app.use('/api/agency', agencyRoutes);
app.use('/api/imports', importRoutes);
app.use('/api/work', workRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'SocialFlow API is running',
    timestamp: new Date().toISOString(),
  });
});

// 404 handler for unmatched routes
app.use((req, res, next) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Error handler middleware (must be last)
app.use(errorHandler);

module.exports = app;
