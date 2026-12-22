/** @format */

const {
  startRecording,
  stopRecording,
} = require("../../services/discord/recorder.service");

const stopRecordingController = async (req, res) => {
  try {
    const audio = await stopRecording();

    return res.status(200).json({
      success: true,
      message: "Recording stopped successfully",
      sessionId: audio.sessionId,
      audio: {
        pcmPath: audio.pcmPath,
        wavPath: audio.wavPath,
      },
    });
  } catch (error) {
    const isNoAudio =
      error.code === "NO_ACTIVE_RECORDING" ||
      /No PCM files found/i.test(error.message);

    if (isNoAudio) {
      return res.status(422).json({
        success: false,
        code: "NO_AUDIO_CAPTURED",
        message:
          "Tidak ada suara peserta yang terekam di voice channel Discord. Pastikan peserta berbicara tanpa mute sebelum mengakhiri rekaman.",
      });
    }

    console.error("Stop recording error:", error);
    return res.status(500).json({
      success: false,
      code: "STOP_RECORDING_FAILED",
      message: error.message || "Gagal menghentikan rekaman Discord.",
    });
  }
};

const startRecordingController = (req, res) => {
  try {
    const session = startRecording();
    return res.status(200).json({
      success: true,
      message: "Recording started",
      sessionId: session.sessionId,
    });
  } catch (error) {
    console.error("Start recording error:", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

module.exports = {
  startRecordingController,
  stopRecordingController,
};
