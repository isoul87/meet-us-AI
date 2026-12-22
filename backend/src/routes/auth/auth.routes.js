const express = require("express");
const { rateLimit } = require("express-rate-limit");
const {
  login,
  demoLogin,
  register,
  refreshAccessToken,
  logout,
} = require("../../controllers/auth/auth.controller");

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Terlalu banyak percobaan autentikasi. Coba lagi beberapa menit lagi.",
  },
});

router.post("/login", authLimiter, login);
router.post("/demo-login", authLimiter, demoLogin);
router.post("/register", authLimiter, register);
router.post("/refresh-token", refreshAccessToken);
router.post("/logout", logout);

module.exports = router;
