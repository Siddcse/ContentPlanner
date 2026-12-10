const express = require('express');
const router = express.Router();

const reportController = require('../controllers/reportController');
const { protect, authorize } = require('../middleware/auth');
const { ensureAgencyAccess } = require('../middleware/agencyAccess');

const { AGENCY_ROLES } = require('../constants/roles');

router.use(protect, ensureAgencyAccess, authorize(...AGENCY_ROLES));

router.get('/overview', reportController.overview);
router.get('/clients', reportController.clientReport);
router.get('/platforms', reportController.platformReport);

module.exports = router;
