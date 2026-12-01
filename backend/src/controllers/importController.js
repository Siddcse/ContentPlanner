const catchAsync = require('../utils/catchAsync');
const importService = require('../services/importService');

exports.parseHtml = catchAsync(async (req, res) => {
  const { clientId } = req.body || {};
  const preview = await importService.parseImportPreview(
    req.file,
    clientId,
    req.user.agencyId
  );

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
