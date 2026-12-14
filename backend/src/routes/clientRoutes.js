const express = require('express');
const router = express.Router();

const clientController = require('../controllers/clientController');
const { logoUpload, singleImageUpload } = require('../config/multer');
const { protect, authorize } = require('../middleware/auth');
const { ensureAgencyAccess } = require('../middleware/agencyAccess');
const { validate } = require('../middleware/validate');
const {
  createClientValidator,
  updateClientValidator,
} = require('../validators/clientValidators');

const { ADMIN_ROLES, AGENCY_ROLES, MANAGEMENT_ROLES } = require('../constants/roles');

// Public logo endpoint (used by <img> tags, which cannot send the auth header)
router.get('/:id/logo', clientController.getClientLogo);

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

router
  .route('/:id/logo')
  .post(
    authorize(...MANAGEMENT_ROLES),
    singleImageUpload(logoUpload, 'logo', 'Logo'),
    clientController.uploadClientLogo
  )
  .delete(authorize(...MANAGEMENT_ROLES), clientController.deleteClientLogo);

module.exports = router;
