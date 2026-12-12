const mediaService = require('../services/mediaService');
const catchAsync = require('../utils/catchAsync');
const ApiError = require('../utils/ApiError');

const upload = catchAsync(async (req, res) => {
  if (!req.file) {
    throw new ApiError('Please upload a file', 400);
  }

  const requestBaseUrl = `${req.protocol}://${req.get('host')}`;
  const media = await mediaService.uploadMedia(
    req.file,
    req.user.agencyId,
    req.body.clientId,
    req.user._id,
    requestBaseUrl
  );

  res.status(201).json({
    success: true,
    data: media,
  });
});

const getAll = catchAsync(async (req, res) => {
  const { media, pagination } = await mediaService.getMedia(
    req.user.agencyId,
    req.query
  );

  res.status(200).json({
    success: true,
    data: media,
    pagination,
  });
});

const deleteMedia = catchAsync(async (req, res) => {
  await mediaService.deleteMedia(req.params.id, req.user.agencyId);

  res.status(200).json({
    success: true,
    message: 'Media deleted successfully',
  });
});

module.exports = {
  upload,
  getAll,
  delete: deleteMedia,
};
