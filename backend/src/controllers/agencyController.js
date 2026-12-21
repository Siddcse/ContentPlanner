const agencyService = require('../services/agencyService');
const aiSettingsService = require('../services/aiSettingsService');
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

const getAiSettings = catchAsync(async (req, res) => {
  const data = await aiSettingsService.getAiSettings(req.user.agencyId);
  res.status(200).json({ success: true, data });
});

const getAiUsage = catchAsync(async (req, res) => {
  const data = await aiSettingsService.getAiUsageReport(req.user.agencyId, req.query);
  res.status(200).json({ success: true, data });
});

const updateAiSettings = catchAsync(async (req, res) => {
  const data = await aiSettingsService.updateAiSettings(req.user.agencyId, req.body);
  res.status(200).json({ success: true, data });
});

const upsertAiProvider = catchAsync(async (req, res) => {
  const data = await aiSettingsService.upsertAiProvider(req.user.agencyId, req.body);
  res.status(200).json({ success: true, data });
});

const deleteAiProvider = catchAsync(async (req, res) => {
  const data = await aiSettingsService.deleteAiProvider(req.user.agencyId, req.params.providerId);
  res.status(200).json({ success: true, data });
});

const testAiProvider = catchAsync(async (req, res) => {
  const result = await aiSettingsService.testAiProviderConnection(
    req.user.agencyId,
    req.params.providerId
  );
  res.status(200).json({ success: true, data: result });
});

const getProviderAvailableModels = catchAsync(async (req, res) => {
  const data = await aiSettingsService.fetchProviderAvailableModels(
    req.user.agencyId,
    req.params.providerId
  );
  res.status(200).json({ success: true, data });
});

const addProviderModel = catchAsync(async (req, res) => {
  const data = await aiSettingsService.addProviderModel(
    req.user.agencyId,
    req.params.providerId,
    req.body
  );
  res.status(200).json({ success: true, data });
});

const updateProviderModel = catchAsync(async (req, res) => {
  const data = await aiSettingsService.updateProviderModel(
    req.user.agencyId,
    req.params.providerId,
    req.params.modelId,
    req.body
  );
  res.status(200).json({ success: true, data });
});

const deleteProviderModel = catchAsync(async (req, res) => {
  const data = await aiSettingsService.deleteProviderModel(
    req.user.agencyId,
    req.params.providerId,
    req.params.modelId
  );
  res.status(200).json({ success: true, data });
});

module.exports = {
  getAgency,
  updateAgency,
  getAgencyFeatures,
  getAiSettings,
  getAiUsage,
  updateAiSettings,
  upsertAiProvider,
  deleteAiProvider,
  testAiProvider,
  getProviderAvailableModels,
  addProviderModel,
  updateProviderModel,
  deleteProviderModel,
};
