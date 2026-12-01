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
  limits: { fileSize: 5 * 1024 * 1024 },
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

router.use(protect, ensureAgencyAccess);

router.post(
  '/parse',
  authorize('agency_admin'),
  htmlUpload.single('file'),
  importController.parseHtml
);

router.post(
  '/confirm',
  authorize('agency_admin'),
  importController.confirmImport
);

router.get(
  '/batches',
  authorize('agency_admin', 'team_member'),
  importController.getBatches
);

module.exports = router;
