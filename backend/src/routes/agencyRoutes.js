const express = require('express');
const router = express.Router();

const agencyController = require('../controllers/agencyController');
const { protect, authorize } = require('../middleware/auth');
const { ensureAgencyAccess } = require('../middleware/agencyAccess');
const { ROLES, ADMIN_ROLES } = require('../constants/roles');

router.use(protect, ensureAgencyAccess);

router.get('/features', agencyController.getAgencyFeatures);

router
  .route('/ai-settings')
  .get(authorize(...ADMIN_ROLES), agencyController.getAiSettings)
  .put(authorize(...ADMIN_ROLES), agencyController.updateAiSettings);

router.get(
  '/ai-settings/usage',
  authorize(...ADMIN_ROLES),
  agencyController.getAiUsage
);

router
  .route('/ai-settings/providers')
  .post(authorize(...ADMIN_ROLES), agencyController.upsertAiProvider);

router
  .route('/ai-settings/providers/:providerId')
  .delete(authorize(...ADMIN_ROLES), agencyController.deleteAiProvider);

router.post(
  '/ai-settings/providers/:providerId/test',
  authorize(...ADMIN_ROLES),
  agencyController.testAiProvider
);

router.get(
  '/ai-settings/providers/:providerId/available-models',
  authorize(...ADMIN_ROLES),
  agencyController.getProviderAvailableModels
);

router.post(
  '/ai-settings/providers/:providerId/models',
  authorize(...ADMIN_ROLES),
  agencyController.addProviderModel
);

router
  .route('/ai-settings/providers/:providerId/models/:modelId')
  .patch(authorize(...ADMIN_ROLES), agencyController.updateProviderModel)
  .delete(authorize(...ADMIN_ROLES), agencyController.deleteProviderModel);

router
  .route('/')
  .get(authorize(...ADMIN_ROLES), agencyController.getAgency)
  .put(authorize(ROLES.SUPER_ADMIN), agencyController.updateAgency);

module.exports = router;
