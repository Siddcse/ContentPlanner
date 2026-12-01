const socialAccountService = require('../services/socialAccountService');
const catchAsync = require('../utils/catchAsync');

const getSocialAccounts = catchAsync(async (req, res) => {
  const accounts = await socialAccountService.getSocialAccounts(
    req.agencyId,
    req.query.clientId,
    req.user
  );

  res.status(200).json({
    success: true,
    data: accounts,
  });
});

const createSocialAccount = catchAsync(async (req, res) => {
  const account = await socialAccountService.createSocialAccount(
    req.body,
    req.agencyId
  );

  res.status(201).json({
    success: true,
    data: account,
  });
});

const updateSocialAccount = catchAsync(async (req, res) => {
  const account = await socialAccountService.updateSocialAccount(
    req.params.id,
    req.body,
    req.agencyId
  );

  res.status(200).json({
    success: true,
    data: account,
  });
});

const deleteSocialAccount = catchAsync(async (req, res) => {
  const account = await socialAccountService.deleteSocialAccount(
    req.params.id,
    req.agencyId
  );

  res.status(200).json({
    success: true,
    data: account,
    message: 'Social account deleted successfully',
  });
});

module.exports = {
  getSocialAccounts,
  createSocialAccount,
  updateSocialAccount,
  deleteSocialAccount,
};
