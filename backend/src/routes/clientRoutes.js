const express = require('express');
const router = express.Router();

const clientController = require('../controllers/clientController');
const { protect, authorize } = require('../middleware/auth');
const { ensureAgencyAccess } = require('../middleware/agencyAccess');
const { validate } = require('../middleware/validate');
const {
  createClientValidator,
  updateClientValidator,
} = require('../validators/clientValidators');

const { ADMIN_ROLES, AGENCY_ROLES } = require('../constants/roles');

router.use(protect, ensureAgencyAccess);

router
  .route('/')
  .get(authorize(...AGENCY_ROLES), clientController.getClients)
  .post(
    authorize(...ADMIN_ROLES),
    validate(createClientValidator),
    clientController.createClient
  );

router
  .route('/:id')
  .get(authorize(...AGENCY_ROLES), clientController.getClient)
  .put(
    authorize(...ADMIN_ROLES),
    validate(updateClientValidator),
    clientController.updateClient
  )
  .delete(authorize(...ADMIN_ROLES), clientController.deleteClient);

module.exports = router;
