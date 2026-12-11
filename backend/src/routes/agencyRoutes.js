const express = require('express');
const router = express.Router();

const agencyController = require('../controllers/agencyController');
const { protect, authorize } = require('../middleware/auth');
const { ensureAgencyAccess } = require('../middleware/agencyAccess');
const { ROLES, ADMIN_ROLES } = require('../constants/roles');

router.use(protect, ensureAgencyAccess);

router.get('/features', agencyController.getAgencyFeatures);

router
  .route('/')
  .get(authorize(...ADMIN_ROLES), agencyController.getAgency)
  .put(authorize(ROLES.SUPER_ADMIN), agencyController.updateAgency);

module.exports = router;
