const express = require('express');
const multer = require('multer');
const path = require('path');
const router = express.Router();

const importController = require('../controllers/importController');
const { protect, authorize } = require('../middleware/auth');
const { ensureAgencyAccess } = require('../middleware/agencyAccess');
const ApiError = require('../utils/ApiError');

const htmlUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const isHtmlMime =
      file.mimetype === 'text/html' ||
      file.mimetype === 'application/xhtml+xml' ||
      file.mimetype === 'text/plain';
    if (ext === '.html' || ext === '.htm' || isHtmlMime) {
      cb(null, true);
    } else {
      cb(new ApiError('Only .html or .htm files are allowed', 400), false);
    }
  },
});

const { MANAGEMENT_ROLES, AGENCY_ROLES } = require('../constants/roles');

router.use(protect, ensureAgencyAccess);

router.post(
  '/parse',
  authorize(...MANAGEMENT_ROLES),
  htmlUpload.single('file'),
  importController.parseHtml
);

router.post(
  '/fetch-url',
  authorize(...MANAGEMENT_ROLES),
  importController.fetchUrl
);

router.post(
  '/confirm',
  authorize(...MANAGEMENT_ROLES),
  importController.confirmImport
);

router.get(
  '/batches',
  authorize(...AGENCY_ROLES),
  importController.getBatches
);

router.get(
  '/profiles',
  authorize(...MANAGEMENT_ROLES),
  importController.getProfiles
);

router.delete(
  '/profiles/:id',
  authorize(...MANAGEMENT_ROLES),
  importController.deleteProfile
);

module.exports = router;
