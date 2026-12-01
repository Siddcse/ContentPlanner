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

router.use(protect, ensureAgencyAccess);

router
  .route('/')
  .get(authorize('agency_admin', 'team_member'), clientController.getClients)
  .post(
    authorize('agency_admin'),
    validate(createClientValidator),
    clientController.createClient
  );

router
  .route('/:id')
  .get(authorize('agency_admin', 'team_member'), clientController.getClient)
  .put(
    authorize('agency_admin'),
    validate(updateClientValidator),
    clientController.updateClient
  )
  .delete(authorize('agency_admin'), clientController.deleteClient);

module.exports = router;
