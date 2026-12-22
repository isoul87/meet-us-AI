/** @format */

const fs = require("fs");
const path = require("path");

const WHISPER_MODEL_FILES = {
  tiny: "ggml-tiny.bin",
  "tiny.en": "ggml-tiny.en.bin",
  base: "ggml-base.bin",
  "base.en": "ggml-base.en.bin",
  small: "ggml-small.bin",
  "small.en": "ggml-small.en.bin",
  medium: "ggml-medium.bin",
  "medium.en": "ggml-medium.en.bin",
  "large-v1": "ggml-large-v1.bin",
  large: "ggml-large.bin",
};

const isLocalWhisperReady = (model) => {
  try {
    const pkgDir = path.dirname(require.resolve("audio2textjs/package.json"));
    const binDir = path.join(
      pkgDir,
      "src",
      "bin",
      process.platform === "win32" ? "win32" : "linux",
    );
    const whisperBin = path.join(
      binDir,
      process.platform === "win32" ? "whisper.exe" : "whisper",
    );
    const ffmpegBin = path.join(
      binDir,
      process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg",
    );
    const ffprobeBin = path.join(
      binDir,
      process.platform === "win32" ? "ffprobe.exe" : "ffprobe",
    );
    const modelFile = path.join(
      pkgDir,
      "src",
      "models",
      WHISPER_MODEL_FILES[model] || `ggml-${model}.bin`,
    );

    const requiredFiles = [whisperBin, ffmpegBin, ffprobeBin, modelFile];
    return requiredFiles.every(
      (file) => fs.existsSync(file) && fs.statSync(file).size > 1024,
    );
  } catch {
    return false;
  }
};

/**
 * Transcribe an audio file into a single plain-text string using Audio2TextJS (Whisper).
 *
 * @param {string} inputFilePath - Absolute or relative path to the audio file.
 * @param {object} [options]
 * @param {string} [options.model="small"] - Whisper model name.
 * @param {string} [options.language="id"] - Language code.
 * @param {number} [options.threads=8] - Number of CPU threads.
 * @param {number} [options.processors=2] - Number of processors.
 * @returns {Promise<string>} Full transcription text joined into a single string.
 */
const transcribeAudioToText = async (inputFilePath, options = {}) => {
  if (!inputFilePath || !fs.existsSync(inputFilePath)) {
    throw new Error(`Audio file not found: ${inputFilePath}`);
  }

  const {
    model = "small",
    language = "id",
    threads = 8,
    processors = 2,
  } = options;

  if (!isLocalWhisperReady(model)) {
    throw new Error(
      `Biner atau model Whisper lokal '${model}' belum tersedia untuk transkripsi cepat`,
    );
  }

  const { default: Audio2TextJS } = await import("audio2textjs");

  const converter = new Audio2TextJS({
    threads,
    processors,
    outputJson: true,
  });

  const cleanupPaths = new Set([
    `${inputFilePath}.TEMP.wav`,
    `${inputFilePath}.OUTPUT.wav`,
    `${inputFilePath}.json`,
    `${inputFilePath}.TEMP.wav.json`,
    `${inputFilePath}.OUTPUT.wav.json`,
  ]);

  try {
    const result = await converter.runWhisper(inputFilePath, model, language);
    if (!result.success) {
      throw new Error(result.message || "Transcription failed");
    }

    const outputFiles = Array.isArray(result.output) ? result.output : [];
    for (const outputFile of outputFiles) {
      if (typeof outputFile.outputFile !== "string") continue;
      cleanupPaths.add(outputFile.outputFile);
      if (outputFile.outputFile.endsWith(".json")) {
        const convertedAudioPath = outputFile.outputFile.slice(0, -5);
        if (convertedAudioPath !== inputFilePath) {
          cleanupPaths.add(convertedAudioPath);
        }
      }
    }

    const jsonOutput = Array.isArray(result.output)
      ? outputFiles.find((item) => item.type === "json")?.data
      : result.output;
    const transcriptionText = Array.isArray(jsonOutput?.transcription)
      ? jsonOutput.transcription
          .map((item) => item.text?.trim())
          .filter(Boolean)
          .join(" ")
      : typeof jsonOutput === "string"
        ? jsonOutput.trim()
        : "";

    return transcriptionText;
  } finally {
    await Promise.all(
      Array.from(cleanupPaths, async (filePath) => {
        try {
          await fs.promises.unlink(filePath);
        } catch (error) {
          if (error.code !== "ENOENT") {
            console.error("Failed to remove Whisper temporary file:", error);
          }
        }
      }),
    );
  }
};

module.exports = { transcribeAudioToText };
