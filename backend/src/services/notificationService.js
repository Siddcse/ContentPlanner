const { Notification } = require('../models');
const ApiError = require('../utils/ApiError');
const ApiFeatures = require('../utils/apiFeatures');
const { emitToUser } = require('../sockets/socket');

/**
 * Get notifications for a user.
 */
const getNotifications = async (userId, agencyId, queryStr = {}) => {
  const features = new ApiFeatures(
    Notification.find({ recipientId: userId, agencyId })
      .populate('senderId', 'name email avatar')
      .populate('relatedPostId', 'title')
      .populate('relatedClientId', 'name'),
    queryStr
  )
    .filter()
    .sort()
    .paginate();

  const notifications = await features.query;
  const total = await Notification.countDocuments({ recipientId: userId, agencyId });
  const unreadCount = await Notification.countDocuments({ recipientId: userId, agencyId, isRead: false });

  return { notifications, unreadCount, pagination: { ...features.pagination, total } };
};

/**
 * Mark a notification as read.
 */
const markAsRead = async (id, userId) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: id, recipientId: userId },
    { isRead: true },
    { new: true }
  );

  if (!notification) {
    throw new ApiError('Notification not found', 404);
  }

  return notification;
};

/**
 * Mark all notifications as read for a user.
 */
const markAllAsRead = async (userId, agencyId) => {
  await Notification.updateMany(
    { recipientId: userId, agencyId, isRead: false },
    { isRead: true }
  );

  return { success: true };
};

/**
 * Create a notification – helper used by other services.
 */
const createNotification = async (data) => {
  const notification = await Notification.create(data);
  try {
    emitToUser(data.recipientId, 'notification:new', notification);
  } catch (err) {
    // Ignore socket errors when socket is not initialized (e.g., in tests)
  }
  return notification;
};

module.exports = {
  getNotifications,
  markAsRead,
  markAllAsRead,
  createNotification,
};
