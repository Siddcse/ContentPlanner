const notificationService = require('../services/notificationService');
const catchAsync = require('../utils/catchAsync');

const getAll = catchAsync(async (req, res) => {
  const { notifications, unreadCount, pagination } =
    await notificationService.getNotifications(
      req.user._id,
      req.user.agencyId,
      req.query
    );

  res.status(200).json({
    success: true,
    data: notifications,
    unreadCount,
    pagination,
  });
});

const markRead = catchAsync(async (req, res) => {
  const notification = await notificationService.markAsRead(
    req.params.id,
    req.user._id
  );

  res.status(200).json({
    success: true,
    data: notification,
  });
});

const markAllRead = catchAsync(async (req, res) => {
  await notificationService.markAllAsRead(req.user._id, req.user.agencyId);

  res.status(200).json({
    success: true,
    message: 'All notifications marked as read',
  });
});

module.exports = {
  getAll,
  markRead,
  markAllRead,
};
