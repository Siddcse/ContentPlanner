const express = require('express');
const router = express.Router();

const mediaController = require('../controllers/mediaController');
const upload = require('../config/multer');
const { protect, authorize } = require('../middleware/auth');
const { ensureAgencyAccess } = require('../middleware/agencyAccess');

const { AGENCY_ROLES } = require('../constants/roles');

router.use(protect, ensureAgencyAccess);

router.post('/upload', authorize(...AGENCY_ROLES), upload.single('file'), mediaController.upload);

router.get('/', mediaController.getAll);

router.delete(
  '/:id',
  authorize(...AGENCY_ROLES),
  mediaController.delete
);

module.exports = router;
