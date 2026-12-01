const express = require('express');
const router = express.Router();

const socialAccountController = require('../controllers/socialAccountController');
const { protect, authorize } = require('../middleware/auth');
const { ensureAgencyAccess } = require('../middleware/agencyAccess');

router.use(protect, ensureAgencyAccess);
router.use(authorize('agency_admin', 'team_member'));

router
  .route('/')
  .get(socialAccountController.getSocialAccounts)
  .post(socialAccountController.createSocialAccount);

router
  .route('/:id')
  .put(socialAccountController.updateSocialAccount)
  .delete(socialAccountController.deleteSocialAccount);

module.exports = router;
