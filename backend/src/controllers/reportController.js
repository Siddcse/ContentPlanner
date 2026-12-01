const reportService = require('../services/reportService');
const catchAsync = require('../utils/catchAsync');

const overview = catchAsync(async (req, res) => {
  const data = await reportService.getOverview(req.user.agencyId, req.query, req.user);

  res.status(200).json({
    success: true,
    data,
  });
});

const clientReport = catchAsync(async (req, res) => {
  const data = await reportService.getClientReport(req.user.agencyId, req.query, req.user);

  res.status(200).json({
    success: true,
    data,
  });
});

const platformReport = catchAsync(async (req, res) => {
  const data = await reportService.getPlatformReport(req.user.agencyId, req.query, req.user);

  res.status(200).json({
    success: true,
    data,
  });
});

module.exports = {
  overview,
  clientReport,
  platformReport,
};
