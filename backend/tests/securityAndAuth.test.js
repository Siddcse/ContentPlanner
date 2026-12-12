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
const mediaService = require('../src/services/mediaService');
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
    User.findById = () => ({
      select: async () => ({
        _id: 'user-inactive',
        role: 'editor_designer',
        status: 'inactive',
        agencyId: 'agency-1',
      }),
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
    User.findById = () => ({
      select: async () => ({
        _id: 'user-active',
        role: 'manager',
        status: 'active',
        agencyId: 'agency-1',
      }),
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

  it('protect rejects tokens issued before passwordChangedAt (401)', async () => {
    process.env.JWT_SECRET = 'test-secret-key';
    const token = jwt.sign({ id: 'user-pw-changed', iat: 1000 }, process.env.JWT_SECRET);
    const origFindById = User.findById;
    User.findById = () => ({
      select: async () => ({
        _id: 'user-pw-changed',
        role: 'agency_admin',
        status: 'active',
        agencyId: 'agency-1',
        passwordChangedAt: new Date(2000 * 1000),
      }),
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
      assert.match(res.body.error, /password/i);
    } finally {
      User.findById = origFindById;
    }
  });

  it('forgotPassword returns generic 200 for unknown emails (no enumeration)', async () => {
    const origForgot = authService.forgotPassword;
    authService.forgotPassword = async () => {
      const err = new Error('No user found with that email');
      err.statusCode = 404;
      throw err;
    };
    try {
      const req = { body: { email: 'unknown@example.com' } };
      const res = createMockRes();
      await authController.forgotPassword(req, res, () => {});
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.success, true);
    } finally {
      authService.forgotPassword = origForgot;
    }
  });

  it('approvalService rejects reviewing draft posts (400)', async () => {
    const origFindOne = Post.findOne;
    Post.findOne = async () => ({
      _id: 'post-draft',
      agencyId: 'agency-1',
      clientId: 'client-A',
      status: 'draft',
    });
    try {
      await assert.rejects(
        () =>
          approvalService.approvePost('post-draft', 'user-client-A', 'agency-1', {
            role: 'client',
            clientId: 'client-A',
          }),
        (err) => err.statusCode === 400
      );
    } finally {
      Post.findOne = origFindOne;
    }
  });

  it('updateClient rejects assignedMembers from another agency (400)', async () => {
    const origCount = User.countDocuments;
    User.countDocuments = async () => 0;
    try {
      await assert.rejects(
        () =>
          clientService.updateClient(
            'c1',
            { assignedMembers: ['foreign-user-1'] },
            'agency-1'
          ),
        (err) => err.statusCode === 400
      );
    } finally {
      User.countDocuments = origCount;
    }
  });

  it('mediaService.uploadMedia rejects spoofed MIME magic bytes (400)', async () => {
    await assert.rejects(
      () =>
        mediaService.uploadMedia(
          {
            originalname: 'fake.png',
            mimetype: 'image/png',
            buffer: Buffer.from('MZ_NOT_A_REAL_PNG_FILE_CONTENT'),
            size: 30,
          },
          'agency-1',
          null,
          'user-1'
        ),
      (err) => err.statusCode === 400 && /magic|declared media type/i.test(err.message)
    );
  });

  it('clientService.uploadClientLogo rejects spoofed image magic bytes (400)', async () => {
    await assert.rejects(
      () =>
        clientService.uploadClientLogo(
          '507f1f77bcf86cd799439011',
          {
            originalname: 'fake.png',
            mimetype: 'image/png',
            buffer: Buffer.from('NOT_A_REAL_PNG'),
          },
          'agency-1'
        ),
      (err) => err.statusCode === 400 && /not a valid JPG, PNG or WebP/i.test(err.message)
    );
  });

  it('clientService.uploadClientLogo stores valid PNG and deleteClientLogo clears it', async () => {
    const origFindOneAndUpdate = Client.findOneAndUpdate;
    const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const calls = [];
    Client.findOneAndUpdate = (filter, update) => {
      calls.push({ filter, update });
      return {
        select: () => ({
          populate: async () => ({
            _id: filter._id,
            agencyId: filter.agencyId,
            logo: update.$set ? update.$set.logo : update.logo,
          }),
        }),
      };
    };

    try {
      const clientId = '507f1f77bcf86cd799439011';
      const uploaded = await clientService.uploadClientLogo(
        clientId,
        { originalname: 'logo.png', mimetype: 'image/png', buffer: pngBuf },
        'agency-1'
      );
      assert.equal(calls[0].update.logoMimeType, 'image/png');
      assert.equal(Buffer.isBuffer(calls[0].update.logoData), true);
      assert.match(uploaded.logo, new RegExp(`^/api/clients/${clientId}/logo\\?v=\\d+$`));

      const deleted = await clientService.deleteClientLogo(clientId, 'agency-1');
      assert.equal(deleted.logo, '');
      assert.deepEqual(calls[1].update.$set, { logo: '' });
      assert.deepEqual(calls[1].update.$unset, { logoData: '', logoMimeType: '' });
    } finally {
      Client.findOneAndUpdate = origFindOneAndUpdate;
    }
  });

  it('authorize(...ADMIN_ROLES) allows super_admin and agency_admin but blocks manager/editor', async () => {
    const { ADMIN_ROLES } = require('../src/constants/roles');
    const guard = authorize(...ADMIN_ROLES);

    for (const allowedRole of ['super_admin', 'agency_admin']) {
      let nextCalled = false;
      const res = {
        status() {
          throw new Error('Unexpected status response for allowed role');
        },
      };
      guard({ user: { role: allowedRole } }, res, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, true);
    }

    for (const blockedRole of ['manager', 'editor_designer', 'client']) {
      let statusCode;
      let nextCalled = false;
      const res = {
        status(code) {
          statusCode = code;
          return {
            json() {},
          };
        },
      };
      guard({ user: { role: blockedRole } }, res, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, false);
      assert.equal(statusCode, 403);
    }
  });

  it('clientService.getClientLogo and authService.getAvatar convert BSON Binary to raw Node Buffer', async () => {
    const { Binary } = require('mongodb');
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xde, 0xad]);
    const origClientFindById = Client.findById;
    const origUserFindById = User.findById;

    Client.findById = () => ({
      select: () => ({
        lean: async () => ({
          logoData: new Binary(pngBytes),
          logoMimeType: 'image/png',
        }),
      }),
    });
    User.findById = () => ({
      select: () => ({
        lean: async () => ({
          avatarData: new Binary(pngBytes),
          avatarMimeType: 'image/png',
        }),
      }),
    });

    try {
      const logo = await clientService.getClientLogo('507f1f77bcf86cd799439011');
      assert.equal(Buffer.isBuffer(logo.data), true);
      assert.equal(logo.data.equals(pngBytes), true);
      assert.equal(logo.mimeType, 'image/png');

      const avatar = await authService.getAvatar('507f1f77bcf86cd799439011');
      assert.equal(Buffer.isBuffer(avatar.data), true);
      assert.equal(avatar.data.equals(pngBytes), true);
      assert.equal(avatar.mimeType, 'image/png');
    } finally {
      Client.findById = origClientFindById;
      User.findById = origUserFindById;
    }
  });
});
