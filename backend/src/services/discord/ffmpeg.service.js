/** @format */

const fs = require("fs");
const { spawn } = require("child_process");
const ffmpegStaticPath = require("ffmpeg-static");

const resolveFfmpegBinary = () => {
  if (ffmpegStaticPath && fs.existsSync(ffmpegStaticPath)) {
    return ffmpegStaticPath;
  }
  return "ffmpeg";
};

const convertPcmToWav = (pcmPath, wavPath) => {
  return new Promise((resolve, reject) => {
    const ffmpegBin = resolveFfmpegBinary();
    let stderr = "";

    const ffmpegProcess = spawn(ffmpegBin, [
      "-f",
      "s16le",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-i",
      pcmPath,
      "-c:a",
      "pcm_s16le",
      "-y",
      wavPath,
    ]);

    ffmpegProcess.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    ffmpegProcess.on("close", (code) => {
      if (code === 0) {
        console.log(`Successfully converted to WAV: ${wavPath}`);
        resolve(wavPath);
      } else {
        reject(
          new Error(
            `FFmpeg gagal mengonversi PCM ke WAV dengan kode ${code}: ${stderr.trim()}`,
          ),
        );
      }
    });

    ffmpegProcess.on("error", (error) => {
      reject(
        new Error(
          `Biner FFmpeg tidak dapat dijalankan di ${ffmpegBin}: ${error.message}`,
        ),
      );
    });
  });
};

module.exports = {
  convertPcmToWav,
};
