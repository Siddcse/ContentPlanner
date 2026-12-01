const express = require('express');
const router = express.Router();

const agencyController = require('../controllers/agencyController');
const { protect, authorize } = require('../middleware/auth');
const { ensureAgencyAccess } = require('../middleware/agencyAccess');

router.use(protect, ensureAgencyAccess);

router
  .route('/')
  .get(agencyController.getAgency)
  .put(authorize('agency_admin'), agencyController.updateAgency);

module.exports = router;
