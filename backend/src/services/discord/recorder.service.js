/** @format */

const prism = require("prism-media");
const fs = require("fs");
const { EndBehaviorType } = require("@discordjs/voice");

const {
  generateFilePaths,
  createMeetingSession,
} = require("../../utils/discord/file.util");

const {
  finalizeMeetingAudio,
} = require("../../services/discord/audio.service");

let currentSession = null;
const activePcmStreams = new Set();

const waitForActivePcmStreams = () => {
  return Promise.all(
    [...activePcmStreams].map((stream) => {
      return new Promise((resolve) => {
        if (stream.destroyed || stream.writableEnded) {
          activePcmStreams.delete(stream);
          resolve();
          return;
        }

        const timer = setTimeout(() => {
          try {
            stream.end();
          } catch {}
          activePcmStreams.delete(stream);
          resolve();
        }, 3000);

        const done = () => {
          clearTimeout(timer);
          activePcmStreams.delete(stream);
          resolve();
        };

        stream.once("finish", done);
        stream.once("close", done);
        stream.once("error", done);
      });
    }),
  );
};

const startRecording = () => {
  if (currentSession) {
    return currentSession;
  }

  currentSession = createMeetingSession();
  console.log("Recording started for session:", currentSession.sessionId);
  return currentSession;
};

const stopRecording = async () => {
  const session = currentSession;
  currentSession = null;

  await waitForActivePcmStreams();

  if (!session) {
    const err = new Error("Belum ada sesi rekaman aktif.");
    err.statusCode = 422;
    err.code = "NO_ACTIVE_RECORDING";
    throw err;
  }

  const audio = await finalizeMeetingAudio(session);
  return {
    ...audio,
    sessionId: session.sessionId,
  };
};

const getCurrentSession = () => currentSession;

const handleUserSpeaking = (receiver, userId) => {
  if (!currentSession || !currentSession.segmentsPath) {
    return;
  }

  const session = currentSession;
  console.log(`User ${userId} is speaking`);

  let opusStream;
  let pcmStream;
  let pcmFileStream;

  try {
    opusStream = receiver.subscribe(userId, {
      end: {
        behavior: EndBehaviorType.AfterSilence,
        duration: 1000,
      },
    });

    pcmStream = new prism.opus.Decoder({
      rate: 48000,
      channels: 2,
      frameSize: 960,
    });

    const { pcmPath } = generateFilePaths(session.segmentsPath, userId);
    pcmFileStream = fs.createWriteStream(pcmPath);
    activePcmStreams.add(pcmFileStream);

    const cleanupStream = () => {
      activePcmStreams.delete(pcmFileStream);
    };

    opusStream.on("error", (err) => {
      console.warn("[Discord Recorder] Opus stream warning:", err.message);
      pcmFileStream.end();
      cleanupStream();
    });

    pcmStream.on("error", (err) => {
      console.warn("[Discord Recorder] Opus decoder warning:", err.message);
      pcmFileStream.end();
      cleanupStream();
    });

    pcmFileStream.on("finish", cleanupStream);
    pcmFileStream.on("close", cleanupStream);
    pcmFileStream.on("error", (err) => {
      console.error("[Discord Recorder] PCM write error:", err.message);
      cleanupStream();
    });

    opusStream.pipe(pcmStream).pipe(pcmFileStream);
  } catch (err) {
    console.error("[Discord Recorder] Failed to capture user audio:", err.message);
    if (pcmFileStream) activePcmStreams.delete(pcmFileStream);
  }
};

module.exports = {
  handleUserSpeaking,
  startRecording,
  stopRecording,
  getCurrentSession,
};
