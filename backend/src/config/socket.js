/** @format */

const { Server } = require("socket.io");
const cookieParser = require("cookie-parser");
const { verifyAccessToken } = require("../utils/JWTToken.util");

let io = null;

const parseCookies = (cookieHeader) => {
  if (!cookieHeader || typeof cookieHeader !== "string") return {};
  return cookieHeader.split(";").reduce((acc, pair) => {
    const idx = pair.indexOf("=");
    if (idx === -1) return acc;
    const key = pair.slice(0, idx).trim();
    const val = decodeURIComponent(pair.slice(idx + 1).trim());
    acc[key] = val;
    return acc;
  }, {});
};

const extractSocketToken = (socket) => {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === "string" && authToken.trim()) {
    return authToken.replace(/^Bearer\s+/i, "").trim();
  }

  const headerAuth = socket.handshake.headers?.authorization;
  if (typeof headerAuth === "string" && headerAuth.startsWith("Bearer ")) {
    return headerAuth.slice(7).trim();
  }

  const cookies = parseCookies(socket.handshake.headers?.cookie);
  if (cookies.accessToken && process.env.SECRET_COOKIE) {
    const unsigned = cookieParser.signedCookie(
      cookies.accessToken,
      process.env.SECRET_COOKIE,
    );
    if (typeof unsigned === "string" && unsigned) return unsigned;
  }

  return null;
};

const initSocket = (server) => {
  io = new Server(server, {
    cors: {
      origin: process.env.CORS_ORIGIN || "*",
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      credentials: true,
    },
  });

  io.use((socket, next) => {
    const token = extractSocketToken(socket);
    if (!token) {
      return next(new Error("Unauthorized socket connection"));
    }

    try {
      const { payload } = verifyAccessToken(token);
      if (!payload?.id) {
        return next(new Error("Invalid socket token"));
      }
      socket.data.userId = String(payload.id);
      return next();
    } catch {
      return next(new Error("Invalid or expired socket token"));
    }
  });

  io.on("connection", (socket) => {
    const authenticatedUserId = socket.data.userId;
    if (authenticatedUserId) {
      socket.join(`user_${authenticatedUserId}`);
    }

    socket.on("join", (userId) => {
      if (!userId || String(userId) !== authenticatedUserId) {
        return;
      }
      socket.join(`user_${authenticatedUserId}`);
    });

    socket.on("leave", (userId) => {
      if (!userId || String(userId) !== authenticatedUserId) {
        return;
      }
      socket.leave(`user_${authenticatedUserId}`);
    });
  });

  return io;
};

const getIO = () => io;

module.exports = { initSocket, getIO };
