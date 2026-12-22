/** @format */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const { ValidationError } = require("../utils/errors.util");

const ALLOWED_AUDIO_EXTENSIONS = new Set([
  ".wav",
  ".mp3",
  ".webm",
  ".ogg",
  ".m4a",
  ".mp4",
  ".aac",
  ".flac",
]);

const audioFileFilter = (req, file, cb) => {
  const extension = path.extname(file.originalname || "").toLowerCase();
  const mime = String(file.mimetype || "").toLowerCase();
  const isAllowedMime =
    mime.startsWith("audio/") || mime === "video/webm" || mime === "application/ogg";
  const isAllowedExt = !extension || ALLOWED_AUDIO_EXTENSIONS.has(extension);

  if (isAllowedMime && isAllowedExt) {
    return cb(null, true);
  }

  return cb(
    new ValidationError(
      "Format file audio tidak didukung. Gunakan WAV, MP3, WebM, OGG, atau M4A.",
    ),
  );
};

const meetingAudioDirectory = path.resolve(
  process.cwd(),
  "uploads",
  "meeting-audio",
);

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    fs.mkdirSync(meetingAudioDirectory, { recursive: true });
    cb(null, meetingAudioDirectory);
  },
  filename: function (req, file, cb) {
    const extension = path.extname(file.originalname).toLowerCase();
    cb(null, `meeting-${crypto.randomBytes(16).toString("hex")}${extension}`);
  },
});

const upload = multer({
  storage,
  fileFilter: audioFileFilter,
  limits: { fileSize: 100 * 1024 * 1024 },
});

const audio2textDirectory = path.resolve(
  process.cwd(),
  "uploads",
  "audio2text",
);

const audio2textStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    fs.mkdirSync(audio2textDirectory, { recursive: true });
    cb(null, audio2textDirectory);
  },
  filename: function (req, file, cb) {
    const extension = path.extname(file.originalname);
    cb(
      null,
      `audio-${Date.now()}-${Math.round(Math.random() * 1e6)}${extension}`,
    );
  },
});

const audio2textUpload = multer({
  storage: audio2textStorage,
  fileFilter: audioFileFilter,
  limits: { fileSize: 100 * 1024 * 1024 },
});

module.exports = { upload, audio2textUpload };
