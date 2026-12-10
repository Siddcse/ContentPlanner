const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const { protect, authorize } = require('../src/middleware/auth');
const { ensureAgencyAccess } = require('../src/middleware/agencyAccess');
const sendToken = require('../src/utils/sendToken');
const ApiFeatures = require('../src/utils/apiFeatures');
const approvalService = require('../src/services/approvalService');
const authService = require('../src/services/authService');
const authController = require('../src/controllers/authController');
const { User, Post, Approval } = require('../src/models');
const upload = require('../src/config/multer');

const origJwtSecret = process.env.JWT_SECRET;
const origNodeEnv = process.env.NODE_ENV;

afterEach(() => {
  process.env.JWT_SECRET = origJwtSecret;
  process.env.NODE_ENV = origNodeEnv;
});

const createMockRes = () => {
  const res = {
    statusCode: 200,
    body: null,
    cookiesSet: [],
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    cookie(name, value, options) {
      this.cookiesSet.push({ name, value, options });
      return this;
    },
  };
  return res;
};

describe('Security, Auth, RBAC & Multi-Tenancy Suite', () => {
  it('protect rejects requests with no token (401)', async () => {
    const req = { cookies: {}, headers: {} };
    const res = createMockRes();
    let nextCalled = false;
    await protect(req, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
  });

  it('protect rejects inactive users even with a valid JWT (401)', async () => {
    process.env.JWT_SECRET = 'test-secret-key';
    const token = jwt.sign({ id: 'user-inactive' }, process.env.JWT_SECRET);
    const origFindById = User.findById;
    User.findById = async () => ({
      _id: 'user-inactive',
      role: 'editor_designer',
      status: 'inactive',
      agencyId: 'agency-1',
    });

    try {
      const req = { cookies: { token }, headers: {} };
      const res = createMockRes();
      let nextCalled = false;
      await protect(req, res, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, false);
      assert.equal(res.statusCode, 401);
      assert.match(res.body.error, /inactive/i);
    } finally {
      User.findById = origFindById;
    }
  });

  it('protect accepts active user via Authorization Bearer header', async () => {
    process.env.JWT_SECRET = 'test-secret-key';
    const token = jwt.sign({ id: 'user-active' }, process.env.JWT_SECRET);
    const origFindById = User.findById;
    User.findById = async () => ({
      _id: 'user-active',
      role: 'manager',
      status: 'active',
      agencyId: 'agency-1',
    });

    try {
      const req = { cookies: {}, headers: { authorization: `Bearer ${token}` } };
      const res = createMockRes();
      let nextCalled = false;
      await protect(req, res, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, true);
      assert.equal(req.user._id, 'user-active');
    } finally {
      User.findById = origFindById;
    }
  });

  it('authorize blocks unauthorized roles with 403', () => {
    const middleware = authorize('super_admin', 'agency_admin');
    const req = { user: { role: 'client' } };
    const res = createMockRes();
    let nextCalled = false;
    middleware(req, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 403);
  });

  it('ensureAgencyAccess rejects users without agencyId (403)', () => {
    const req = { user: { role: 'agency_admin', agencyId: null } };
    const res = createMockRes();
    let nextCalled = false;
    ensureAgencyAccess(req, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 403);
  });

  it('sendToken uses cross-site compatible cookie flags in production', () => {
    process.env.JWT_SECRET = 'test-secret-key';
    process.env.NODE_ENV = 'production';
    const res = createMockRes();
    sendToken(
      { _id: 'u1', name: 'A', email: 'a@b.com', role: 'agency_admin', agencyId: 'ag1' },
      200,
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.cookiesSet[0].options.httpOnly, true);
    assert.equal(res.cookiesSet[0].options.secure, true);
    assert.equal(res.cookiesSet[0].options.sameSite, 'none');
  });

  it('forgotPassword never leaks resetToken in HTTP response', async () => {
    const origForgot = authService.forgotPassword;
    authService.forgotPassword = async () => 'secret-reset-token-123';
    try {
      const req = { body: { email: 'user@example.com' } };
      const res = createMockRes();
      await authController.forgotPassword(req, res, () => {});
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.token, undefined);
    } finally {
      authService.forgotPassword = origForgot;
    }
  });

  it('approvalService blocks client user from approving another client post (403)', async () => {
    const origFindOne = Post.findOne;
    Post.findOne = async () => ({
      _id: 'post-1',
      agencyId: 'agency-1',
      clientId: 'client-B',
      status: 'pending_approval',
    });
    try {
      await assert.rejects(
        () =>
          approvalService.approvePost('post-1', 'user-client-A', 'agency-1', {
            role: 'client',
            clientId: 'client-A',
          }),
        (err) => err.statusCode === 403
      );
    } finally {
      Post.findOne = origFindOne;
    }
  });

  it('ApiFeatures strips protected keys and operator injection from filter() and escapes search()', () => {
    let capturedFind = [];
    const mockQuery = {
      find(obj) {
        capturedFind.push(obj);
        return this;
      },
    };

    const features = new ApiFeatures(mockQuery, {
      agencyId: 'evil-agency',
      isDeleted: 'false',
      $where: '1==1',
      'user.role': 'super_admin',
      status: 'draft',
      search: 'test.*(evil)',
    });

    features.filter().search();
    assert.deepEqual(capturedFind[0], { status: 'draft' });
    assert.equal(capturedFind[1].$or[0].name.$regex, 'test\\.\\*\\(evil\\)');
  });

  it('multer fileFilter rejects disallowed MIME types with 400 ApiError', () => {
    const fileFilter = upload.fileFilter;
    let capturedErr = null;
    fileFilter({}, { mimetype: 'application/x-msdownload' }, (err) => {
      capturedErr = err;
    });
    assert.ok(capturedErr);
    assert.equal(capturedErr.statusCode, 400);
  });
});
