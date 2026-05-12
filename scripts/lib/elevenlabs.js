const { basename } = require("node:path");

const SPEECH_TO_TEXT_ENDPOINT = "https://api.elevenlabs.io/v1/speech-to-text";

async function transcribeVideo({ apiKey, file, modelId, languageCode }) {
  const form = new FormData();
  const blob = new Blob([file.bytes], { type: file.mimeType });

  form.append("model_id", modelId);
  form.append("file", blob, basename(file.path));
  if (languageCode) form.append("language_code", languageCode);

  const response = await fetch(SPEECH_TO_TEXT_ENDPOINT, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
    },
    body: form,
  });

  const body = await response.text();
  const payload = parseJson(body);

  if (!response.ok) {
    const message = payload?.detail?.message || payload?.message || body || response.statusText;
    throw new Error(`ElevenLabs transcription failed: ${message}`);
  }

  return payload;
}

function parseJson(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

module.exports = {
  transcribeVideo,
};
