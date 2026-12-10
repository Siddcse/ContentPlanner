/**
 * Reusable query helper for Mongoose: search, filter, sort, field-select, paginate.
 */
class ApiFeatures {
  constructor(query, queryStr) {
    this.query = query;
    this.queryStr = queryStr;
    this.pagination = {};
  }

  /**
   * Text search on name / title fields.
   */
  search() {
    if (this.queryStr.search) {
      const escaped = String(this.queryStr.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const keyword = {
        $or: [
          { name: { $regex: escaped, $options: 'i' } },
          { title: { $regex: escaped, $options: 'i' } },
        ],
      };
      this.query = this.query.find(keyword);
    }
    return this;
  }

  /**
   * Advanced filtering – strips reserved/protected keys and operator injection.
   */
  filter() {
    const queryCopy = { ...this.queryStr };
    const removeFields = [
      'page',
      'limit',
      'sort',
      'search',
      'fields',
      'agencyId',
      'isDeleted',
      'password',
      'resetPasswordToken',
    ];
    removeFields.forEach((key) => delete queryCopy[key]);
    for (const key of Object.keys(queryCopy)) {
      if (key.startsWith('$') || key.includes('.')) {
        delete queryCopy[key];
      }
    }

    // Handle gt, gte, lt, lte, in operators safely
    let queryStr = JSON.stringify(queryCopy);
    queryStr = queryStr.replace(
      /"(gt|gte|lt|lte|in)"\s*:/g,
      (_, op) => `"$${op}":`
    );

    this.query = this.query.find(JSON.parse(queryStr));
    return this;
  }

  /**
   * Sort by queryStr.sort or default to newest first.
   */
  sort() {
    if (this.queryStr.sort) {
      const sortBy = this.queryStr.sort.split(',').join(' ');
      this.query = this.query.sort(sortBy);
    } else {
      this.query = this.query.sort('-createdAt');
    }
    return this;
  }

  /**
   * Limit returned fields.
   */
  limitFields() {
    if (this.queryStr.fields) {
      const fields = this.queryStr.fields.split(',').join(' ');
      this.query = this.query.select(fields);
    } else {
      this.query = this.query.select('-__v');
    }
    return this;
  }

  /**
   * Paginate results.
   */
  paginate() {
    const page = parseInt(this.queryStr.page, 10) || 1;
    const limit = parseInt(this.queryStr.limit, 10) || 10;
    const skip = (page - 1) * limit;

    this.query = this.query.skip(skip).limit(limit);
    this.pagination = { page, limit, total: null };
    return this;
  }
}

module.exports = ApiFeatures;
