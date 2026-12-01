const clientService = require('../services/clientService');
const catchAsync = require('../utils/catchAsync');

const getClients = catchAsync(async (req, res) => {
  const { clients, pagination } = await clientService.getClients(
    req.agencyId,
    req.query,
    req.user
  );

  res.status(200).json({
    success: true,
    data: clients,
    pagination,
  });
});

const getClient = catchAsync(async (req, res) => {
  const client = await clientService.getClient(req.params.id, req.user.agencyId, req.user);

  res.status(200).json({
    success: true,
    data: client,
  });
});

const createClient = catchAsync(async (req, res) => {
  const client = await clientService.createClient(req.body, req.user.agencyId);

  res.status(201).json({
    success: true,
    data: client,
  });
});

const updateClient = catchAsync(async (req, res) => {
  const client = await clientService.updateClient(
    req.params.id,
    req.body,
    req.user.agencyId
  );

  res.status(200).json({
    success: true,
    data: client,
  });
});

const deleteClient = catchAsync(async (req, res) => {
  const client = await clientService.deleteClient(
    req.params.id,
    req.user.agencyId
  );

  res.status(200).json({
    success: true,
    data: client,
    message: 'Client archived successfully',
  });
});

module.exports = {
  getClients,
  getClient,
  createClient,
  updateClient,
  deleteClient,
};
