const crypto = require('crypto');
const mongoose = require('mongoose');

/**
 * Convert a company or user name into a clean, URL-safe slug
 * (e.g. "APL_Alumni Premier League" -> "apl-alumni-premier-league").
 */
function slugifyName(name, fallbackPrefix = 'item') {
  const base = String(name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return base || `${fallbackPrefix}-${crypto.randomBytes(3).toString('hex')}`;
}

function isRandomHexPublicId(value) {
  return typeof value === 'string' && /^(cl|usr)_[a-f0-9]{16}$/.test(value);
}

function isValidObjectId(value) {
  if (!value || typeof value !== 'string') return false;
  if (!/^[a-fA-F0-9]{24}$/.test(value)) return false;
  return mongoose.Types.ObjectId.isValid(value);
}

async function generateUniqueSlug(Model, rawName, agencyId, fallbackPrefix = 'item', excludeId = null) {
  const base = slugifyName(rawName, fallbackPrefix);
  let candidate = base;
  let counter = 2;

  while (counter <= 50) {
    const query = { publicId: candidate };
    if (agencyId) query.agencyId = agencyId;
    if (excludeId) query._id = { $ne: excludeId };
    const exists = await Model.exists(query);
    if (!exists) return candidate;
    candidate = `${base}-${counter}`;
    counter += 1;
  }

  return `${base}-${crypto.randomBytes(2).toString('hex')}`;
}

/**
 * Lazily assign clean URL slugs to existing documents returned from `.lean()`
 * queries (and upgrade any legacy random hex `cl_...` / `usr_...` IDs).
 */
async function ensurePublicIds(Model, docs, prefix) {
  if (!Array.isArray(docs) || docs.length === 0) return docs;

  const ops = [];
  const usedSlugs = new Set(
    docs
      .map((d) => d?.publicId)
      .filter((id) => id && !isRandomHexPublicId(id))
  );

  for (const doc of docs) {
    if (doc && doc._id && (!doc.publicId || isRandomHexPublicId(doc.publicId))) {
      const base = slugifyName(doc.companyName || doc.name, prefix);
      let candidate = base;
      let counter = 2;
      while (usedSlugs.has(candidate)) {
        candidate = `${base}-${counter}`;
        counter += 1;
      }
      // Ensure global uniqueness in DB if another agency already holds this slug
      // (publicId index is unique across collection).
      // eslint-disable-next-line no-await-in-loop
      while (await Model.exists({ publicId: candidate, _id: { $ne: doc._id } })) {
        candidate = `${base}-${counter}`;
        counter += 1;
      }
      usedSlugs.add(candidate);
      doc.publicId = candidate;
      ops.push({
        updateOne: {
          filter: { _id: doc._id },
          update: { $set: { publicId: candidate } },
        },
      });
    }
  }

  if (ops.length > 0) {
    await Model.bulkWrite(ops, { ordered: false }).catch(() => {});
  }

  return docs;
}

/**
 * Resolve either a clean URL slug (`publicId`) or a valid MongoDB ObjectId
 * into the internal `_id`, strictly scoped to `agencyId`.
 * Returns `null` for malformed or unauthorized IDs (preventing CastError).
 */
async function resolveEntityObjectId(Model, idOrSlug, agencyId, _prefix, extraFilter = {}) {
  if (!idOrSlug || !agencyId) return null;
  const raw = String(idOrSlug).trim();

  if (isValidObjectId(raw)) {
    const doc = await Model.findOne({ _id: raw, agencyId, ...extraFilter })
      .select('_id')
      .lean();
    return doc ? doc._id : null;
  }

  if (/^[a-z0-9][a-z0-9_-]*$/i.test(raw)) {
    const doc = await Model.findOne({ publicId: raw, agencyId, ...extraFilter })
      .select('_id')
      .lean();
    return doc ? doc._id : null;
  }

  return null;
}

module.exports = {
  slugifyName,
  generateUniqueSlug,
  isValidObjectId,
  ensurePublicIds,
  resolveEntityObjectId,
};
