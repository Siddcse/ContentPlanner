const teamService = require('../services/teamService');
const catchAsync = require('../utils/catchAsync');

const getTeamMembers = catchAsync(async (req, res) => {
  const members = await teamService.getTeamMembers(req.agencyId);

  res.status(200).json({
    success: true,
    data: members,
  });
});

const updateTeamMember = catchAsync(async (req, res) => {
  const member = await teamService.updateTeamMember(
    req.params.id,
    req.body,
    req.agencyId,
    req.user
  );

  res.status(200).json({
    success: true,
    data: member,
  });
});

const deactivateTeamMember = catchAsync(async (req, res) => {
  if (req.query.permanent === 'true') {
    const member = await teamService.removeTeamMember(
      req.params.id,
      req.agencyId,
      req.user
    );
    return res.status(200).json({
      success: true,
      data: member,
      message: 'Team member removed permanently',
    });
  }

  const member = await teamService.deactivateTeamMember(
    req.params.id,
    req.agencyId,
    req.user
  );

  res.status(200).json({
    success: true,
    data: member,
    message: 'Team member deactivated successfully',
  });
});

module.exports = {
  getTeamMembers,
  updateTeamMember,
  deactivateTeamMember,
};
