const express = require('express');
const router = express.Router();

const socialAccountController = require('../controllers/socialAccountController');
const { protect, authorize } = require('../middleware/auth');
const { ensureAgencyAccess } = require('../middleware/agencyAccess');

const { ADMIN_ROLES, AGENCY_ROLES } = require('../constants/roles');

router.use(protect, ensureAgencyAccess);

router
  .route('/')
  .get(authorize(...AGENCY_ROLES), socialAccountController.getSocialAccounts)
  .post(authorize(...ADMIN_ROLES), socialAccountController.createSocialAccount);

router
  .route('/:id')
  .put(authorize(...ADMIN_ROLES), socialAccountController.updateSocialAccount)
  .delete(authorize(...ADMIN_ROLES), socialAccountController.deleteSocialAccount);

module.exports = router;
