const express = require('express');
const router = express.Router();

const mediaController = require('../controllers/mediaController');
const upload = require('../config/multer');
const { protect, authorize } = require('../middleware/auth');
const { ensureAgencyAccess } = require('../middleware/agencyAccess');

router.use(protect, ensureAgencyAccess);

router.post('/upload', upload.single('file'), mediaController.upload);

router.get('/', mediaController.getAll);

router.delete(
  '/:id',
  authorize('agency_admin', 'team_member'),
  mediaController.delete
);

module.exports = router;
