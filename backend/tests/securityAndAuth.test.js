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
const { User, Post, Approval, Client, WorkActivity } = require('../src/models');
const clientService = require('../src/services/clientService');
const postService = require('../src/services/postService');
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

  it('resetPassword rejects NoSQL operator injection tokens and short passwords', async () => {
    await assert.rejects(
      () => authService.resetPassword({ $ne: null }, 'validPass123'),
      (err) => err.statusCode === 400
    );
    await assert.rejects(
      () => authService.resetPassword('abc123token', '123'),
      (err) => err.statusCode === 400 && /6 characters/i.test(err.message)
    );
  });

  it('forgotPassword rejects non-string email payloads', async () => {
    await assert.rejects(
      () => authService.forgotPassword({ $ne: '' }),
      (err) => err.statusCode === 400
    );
  });

  it('inviteClient rejects clientId belonging to another agency', async () => {
    const origUserFindOne = User.findOne;
    const origClientFindOne = Client.findOne;
    User.findOne = async () => null;
    Client.findOne = () => ({ select: () => ({ lean: async () => null }) });
    try {
      await assert.rejects(
        () =>
          authService.inviteClient(
            { name: 'Client User', email: 'c@test.com' },
            'agency-1',
            'foreign-client-id'
          ),
        (err) => err.statusCode === 404
      );
    } finally {
      User.findOne = origUserFindOne;
      Client.findOne = origClientFindOne;
    }
  });

  it('updateClient strips protected fields like agencyId via allowlist', async () => {
    const origFindAndUpdate = Client.findOneAndUpdate;
    let capturedUpdate = null;
    Client.findOneAndUpdate = async (_filter, update) => {
      capturedUpdate = update;
      return { _id: 'c1', agencyId: 'agency-1', name: 'Updated' };
    };
    try {
      await clientService.updateClient(
        'c1',
        { name: 'Updated', agencyId: 'evil-agency', _id: 'evil-id' },
        'agency-1'
      );
      assert.equal(capturedUpdate.$set.name, 'Updated');
      assert.equal(capturedUpdate.$set.agencyId, undefined);
      assert.equal(capturedUpdate.$set._id, undefined);
    } finally {
      Client.findOneAndUpdate = origFindAndUpdate;
    }
  });

  it('updatePost strips agencyId, createdBy, isDeleted, and activityLog', async () => {
    const origFindOne = Post.findOne;
    const origFindAndUpdate = Post.findOneAndUpdate;
    let capturedUpdate = null;
    Post.findOne = () => ({
      lean: async () => ({ _id: 'p1', agencyId: 'agency-1', title: 'Old', workStatus: 'pending' }),
    });
    Post.findOneAndUpdate = async (_filter, update) => {
      capturedUpdate = update;
      return { _id: 'p1', agencyId: 'agency-1', title: 'New', workStatus: 'pending' };
    };
    try {
      await postService.updatePost(
        'p1',
        {
          title: 'New',
          agencyId: 'evil-agency',
          createdBy: 'evil-user',
          isDeleted: true,
          activityLog: [{ action: 'hacked' }],
        },
        'agency-1'
      );
      assert.equal(capturedUpdate.$set.title, 'New');
      assert.equal(capturedUpdate.$set.agencyId, undefined);
      assert.equal(capturedUpdate.$set.createdBy, undefined);
      assert.equal(capturedUpdate.$set.isDeleted, undefined);
      assert.equal(capturedUpdate.$set.activityLog, undefined);
    } finally {
      Post.findOne = origFindOne;
      Post.findOneAndUpdate = origFindAndUpdate;
    }
  });
});
