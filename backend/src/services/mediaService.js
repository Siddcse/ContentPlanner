const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const cloudinary = require('../config/cloudinary');
const { Media } = require('../models');
const ApiError = require('../utils/ApiError');
const ApiFeatures = require('../utils/apiFeatures');

const hasRealCloudinary = () => {
  const name = process.env.CLOUDINARY_CLOUD_NAME;
  const key = process.env.CLOUDINARY_API_KEY;
  const secret = process.env.CLOUDINARY_API_SECRET;
  return Boolean(name && key && secret && name !== 'demo' && key !== 'demo' && secret !== 'demo');
};

/**
 * Upload media to Cloudinary (or local /uploads fallback in dev) and save to database.
 */
const uploadMedia = async (file, agencyId, clientId, userId) => {
  const resourceType = file.mimetype.startsWith('video') ? 'video' : 'image';
  let fileUrl = '';
  let publicId = '';
  let thumbnailUrl = '';

  if (hasRealCloudinary()) {
    const b64 = Buffer.from(file.buffer).toString('base64');
    const dataURI = `data:${file.mimetype};base64,${b64}`;

    const result = await cloudinary.uploader.upload(dataURI, {
      folder: `socialflow/${agencyId}`,
      resource_type: resourceType,
    });

    fileUrl = result.secure_url;
    publicId = result.public_id;
    thumbnailUrl =
      resourceType === 'video'
        ? result.secure_url.replace(/\.[^.]+$/, '.jpg')
        : result.secure_url;
  } else {
    // Local dev fallback when Cloudinary credentials are not configured
    const uploadsDir = path.join(__dirname, '..', '..', 'uploads', String(agencyId));
    fs.mkdirSync(uploadsDir, { recursive: true });
    const ext = path.extname(file.originalname) || (resourceType === 'video' ? '.mp4' : '.png');
    const filename = `${uuidv4()}${ext}`;
    const fullPath = path.join(uploadsDir, filename);
    fs.writeFileSync(fullPath, file.buffer);

    const baseUrl = process.env.API_PUBLIC_URL || `http://localhost:${process.env.PORT || 5000}`;
    fileUrl = `${baseUrl}/uploads/${agencyId}/${filename}`;
    publicId = `local:${agencyId}/${filename}`;
    thumbnailUrl = fileUrl;
  }

  const media = await Media.create({
    agencyId,
    clientId: clientId || undefined,
    uploadedBy: userId,
    fileName: file.originalname,
    fileType: file.mimetype,
    fileSize: file.size,
    cloudinaryUrl: fileUrl,
    cloudinaryPublicId: publicId,
    thumbnailUrl,
  });

  return media;
};

/**
 * Get all media for an agency with optional search, type, and clientId filters.
 */
const getMedia = async (agencyId, queryStr = {}) => {
  const baseFilter = { agencyId };
  if (queryStr.clientId) {
    baseFilter.clientId = queryStr.clientId;
  }
  if (queryStr.type === 'image') {
    baseFilter.fileType = { $regex: '^image/', $options: 'i' };
  } else if (queryStr.type === 'video') {
    baseFilter.fileType = { $regex: '^video/', $options: 'i' };
  }
  if (queryStr.search) {
    const escaped = String(queryStr.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    baseFilter.fileName = { $regex: escaped, $options: 'i' };
  }

  const cleanQuery = { ...queryStr };
  delete cleanQuery.type;
  delete cleanQuery.search;
  delete cleanQuery.clientId;

  const features = new ApiFeatures(
    Media.find(baseFilter)
      .populate('uploadedBy', 'name email')
      .populate('clientId', 'name companyName'),
    cleanQuery
  )
    .sort()
    .limitFields()
    .paginate();

  const media = await features.query;
  const total = await Media.countDocuments(baseFilter);

  return { media, pagination: { ...features.pagination, total } };
};

/**
 * Delete media from Cloudinary (or local disk) and database.
 */
const deleteMedia = async (id, agencyId) => {
  const media = await Media.findOne({ _id: id, agencyId });

  if (!media) {
    throw new ApiError('Media not found', 404);
  }

  if (media.cloudinaryPublicId) {
    if (media.cloudinaryPublicId.startsWith('local:')) {
      const relPath = media.cloudinaryPublicId.replace('local:', '');
      const fullPath = path.join(__dirname, '..', '..', 'uploads', relPath);
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
    } else if (hasRealCloudinary()) {
      const resourceType = media.fileType.startsWith('video') ? 'video' : 'image';
      await cloudinary.uploader.destroy(media.cloudinaryPublicId, {
        resource_type: resourceType,
      });
    }
  }

  await Media.findByIdAndDelete(id);

  return media;
};

module.exports = {
  uploadMedia,
  getMedia,
  deleteMedia,
};
