const agencyService = require('../services/agencyService');
const catchAsync = require('../utils/catchAsync');

const getAgency = catchAsync(async (req, res) => {
  const agency = await agencyService.getAgency(req.user.agencyId);

  res.status(200).json({
    success: true,
    data: agency,
  });
});

const updateAgency = catchAsync(async (req, res) => {
  const agency = await agencyService.updateAgency(req.user.agencyId, req.body);

  res.status(200).json({
    success: true,
    data: agency,
  });
});

const getAgencyFeatures = catchAsync(async (req, res) => {
  const features = await agencyService.getAgencyFeatures(req.user.agencyId);

  res.status(200).json({
    success: true,
    data: features,
  });
});

module.exports = {
  getAgency,
  updateAgency,
  getAgencyFeatures,
};
