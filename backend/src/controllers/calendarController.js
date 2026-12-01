const calendarService = require('../services/calendarService');
const catchAsync = require('../utils/catchAsync');

const getEvents = catchAsync(async (req, res) => {
  const filters = { ...req.query };

  if (req.user.role === 'client' && req.user.clientId) {
    filters.clientId = req.user.clientId.toString();
  }

  const events = await calendarService.getCalendarEvents(
    req.user.agencyId,
    filters,
    req.user
  );

  res.status(200).json({
    success: true,
    data: events,
  });
});

const reschedule = catchAsync(async (req, res) => {
  const { scheduledDate, scheduledTime } = req.body;

  const post = await calendarService.reschedulePost(
    req.params.postId,
    scheduledDate,
    scheduledTime,
    req.user.agencyId
  );

  res.status(200).json({
    success: true,
    data: post,
  });
});

module.exports = {
  getEvents,
  reschedule,
};
