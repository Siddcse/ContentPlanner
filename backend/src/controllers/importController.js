const catchAsync = require('../utils/catchAsync');
const importService = require('../services/importService');

exports.parseHtml = catchAsync(async (req, res) => {
  const { clientId, forceAi } = req.body || {};
  const preview = await importService.parseImportPreview(
    req.file,
    clientId,
    req.user.agencyId,
    { forceAi: forceAi === true || forceAi === 'true' }
  );

  res.status(200).json({
    success: true,
    data: preview,
  });
});

exports.fetchUrl = catchAsync(async (req, res) => {
  const { url, fragment, clientId, forceAi } = req.body || {};
  const preview = await importService.parseUrlPreview({
    url,
    fragment,
    clientId,
    agencyId: req.user.agencyId,
    forceAi: forceAi === true || forceAi === 'true',
  });

  res.status(200).json({
    success: true,
    data: preview,
  });
});

exports.confirmImport = catchAsync(async (req, res) => {
  const result = await importService.confirmImportPlan(req.body, req.user);

  res.status(201).json({
    success: true,
    data: result,
  });
});

exports.getBatches = catchAsync(async (req, res) => {
  const batches = await importService.getImportBatches(req.user.agencyId, req.query);

  res.status(200).json({
    success: true,
    data: batches,
  });
});

exports.getProfiles = catchAsync(async (req, res) => {
  const profiles = await importService.getMappingProfiles(req.user.agencyId);

  res.status(200).json({
    success: true,
    data: profiles,
  });
});

exports.deleteProfile = catchAsync(async (req, res) => {
  await importService.deleteMappingProfile(req.params.id, req.user.agencyId);

  res.status(200).json({
    success: true,
    message: 'Mapping profile deleted',
  });
});
