const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

let io = null;
// Map<agencyId, Map<userId, connectionCount>>
const agencyOnlineUsers = new Map();

const getOnlineUserIds = (agencyId) => {
  if (!agencyId) return [];
  const agencyMap = agencyOnlineUsers.get(agencyId.toString());
  if (!agencyMap) return [];
  return Array.from(agencyMap.keys());
};

const addOnlineUser = (agencyId, userId) => {
  if (!agencyId || !userId) return false;
  const aKey = agencyId.toString();
  const uKey = userId.toString();
  let agencyMap = agencyOnlineUsers.get(aKey);
  if (!agencyMap) {
    agencyMap = new Map();
    agencyOnlineUsers.set(aKey, agencyMap);
  }
  const prev = agencyMap.get(uKey) || 0;
  agencyMap.set(uKey, prev + 1);
  return prev === 0;
};

const removeOnlineUser = (agencyId, userId) => {
  if (!agencyId || !userId) return false;
  const aKey = agencyId.toString();
  const uKey = userId.toString();
  const agencyMap = agencyOnlineUsers.get(aKey);
  if (!agencyMap) return false;
  const prev = agencyMap.get(uKey) || 0;
  if (prev <= 1) {
    agencyMap.delete(uKey);
    if (agencyMap.size === 0) {
      agencyOnlineUsers.delete(aKey);
    }
    return true;
  }
  agencyMap.set(uKey, prev - 1);
  return false;
};

/**
 * Parse a specific cookie value from a raw Cookie header string.
 */
const parseCookie = (cookieHeader, name) => {
  if (!cookieHeader) return null;
  const cookies = cookieHeader.split(';');
  for (const cookie of cookies) {
    const [key, ...valueParts] = cookie.trim().split('=');
    if (key === name) {
      return decodeURIComponent(valueParts.join('='));
    }
  }
  return null;
};

/**
 * Initialize Socket.io on the given HTTP server with JWT authentication.
 */
const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || 'http://localhost:3000',
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        parseCookie(socket.handshake.headers?.cookie, 'token');

      if (!token) {
        return next(new Error('Authentication error: No token provided'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('+passwordChangedAt');

      if (!user) {
        return next(new Error('Authentication error: User not found'));
      }
      if (user.status !== 'active') {
        return next(new Error('Authentication error: User account is not active'));
      }
      if (
        user.passwordChangedAt &&
        decoded.iat &&
        decoded.iat * 1000 < new Date(user.passwordChangedAt).getTime()
      ) {
        return next(new Error('Authentication error: Session expired after password change'));
      }

      socket.userId = user._id.toString();
      socket.agencyId = user.agencyId ? user.agencyId.toString() : null;
      next();
    } catch (err) {
      next(new Error('Authentication error: Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    if (socket.userId) {
      socket.join(`user:${socket.userId}`);
    }
    if (socket.agencyId) {
      socket.join(`agency:${socket.agencyId}`);
      const becameOnline = addOnlineUser(socket.agencyId, socket.userId);
      if (becameOnline) {
        emitToAgency(socket.agencyId, 'presence:update', {
          onlineUserIds: getOnlineUserIds(socket.agencyId),
        });
      }
    }

    socket.on('disconnect', () => {
      if (socket.agencyId && socket.userId) {
        const wentOffline = removeOnlineUser(socket.agencyId, socket.userId);
        if (wentOffline) {
          emitToAgency(socket.agencyId, 'presence:update', {
            onlineUserIds: getOnlineUserIds(socket.agencyId),
          });
        }
      }
    });
  });

  return io;
};

/**
 * Get the initialized Socket.io instance.
 */
const getIO = () => {
  if (!io) {
    throw new Error('Socket.io has not been initialized');
  }
  return io;
};

/**
 * Emit an event to a specific user's room.
 */
const emitToUser = (userId, event, payload) => {
  if (!io || !userId) return;
  io.to(`user:${userId.toString()}`).emit(event, payload);
};

/**
 * Emit an event to an entire agency's room.
 */
const emitToAgency = (agencyId, event, payload) => {
  if (!io || !agencyId) return;
  io.to(`agency:${agencyId.toString()}`).emit(event, payload);
};

module.exports = {
  initSocket,
  getIO,
  emitToUser,
  emitToAgency,
  getOnlineUserIds,
};
