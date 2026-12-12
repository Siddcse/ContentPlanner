const multer = require('multer');
const ApiError = require('../utils/ApiError');

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const allowedTypes = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'video/mp4',
  ];

  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new ApiError('Only images (jpg, jpeg, png, webp) and videos (mp4) are allowed', 400), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50 MB
  },
});

const createImageUpload = (label) =>
  multer({
    storage,
    fileFilter: (req, file, cb) => {
      if (['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new ApiError(`${label} must be a JPG, PNG or WebP image`, 400), false);
      }
    },
    limits: {
      fileSize: 2 * 1024 * 1024, // 2 MB
    },
  });

const avatarUpload = createImageUpload('Avatar');
const logoUpload = createImageUpload('Logo');

const singleImageUpload = (uploader, fieldName, label) => (req, res, next) =>
  uploader.single(fieldName)(req, res, (err) => {
    if (err && err.code === 'LIMIT_FILE_SIZE') {
      return next(new ApiError(`${label} must be 2 MB or smaller`, 400));
    }
    return next(err);
  });

module.exports = upload;
module.exports.avatarUpload = avatarUpload;
module.exports.logoUpload = logoUpload;
module.exports.singleImageUpload = singleImageUpload;
