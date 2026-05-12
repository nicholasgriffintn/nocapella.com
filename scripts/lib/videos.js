const { copyFile, mkdir, readFile, writeFile } = require("node:fs/promises");
const { extname, join } = require("node:path");

const DEFAULT_THEME = {
  primary: "#ff2f7d",
  secondary: "#ffe600",
  accent: "#34f5c5",
  backdrop: "#07070a",
  animation: "bounce",
};

const MIME_TYPES = {
  ".avi": "video/x-msvideo",
  ".m4v": "video/mp4",
  ".mkv": "video/x-matroska",
  ".mov": "video/quicktime",
  ".mp4": "video/mp4",
  ".mpeg": "video/mpeg",
  ".mpg": "video/mpeg",
  ".webm": "video/webm",
  ".wmv": "video/x-ms-wmv",
};

async function addVideoToLibrary({ libraryPath, video }) {
  const existing = JSON.parse(await readFile(libraryPath, "utf8"));
  const videos = Array.isArray(existing.videos) ? existing.videos : [];
  const nextVideos = [...videos.filter((item) => item.id !== video.id), video];

  await writeFile(
    libraryPath,
    `${JSON.stringify({ version: existing.version || 1, videos: nextVideos }, null, 2)}\n`
  );
}

async function copyVideoToPublic({ sourcePath, publicDirectory, id }) {
  const extension = extname(sourcePath).toLowerCase();
  const fileName = `${id}${extension}`;
  const outputPath = join(publicDirectory, fileName);

  await mkdir(publicDirectory, { recursive: true });
  await copyFile(sourcePath, outputPath);

  return {
    publicSrc: `/videos/${fileName}`,
    mimeType: MIME_TYPES[extension] || "application/octet-stream",
  };
}

function buildVideoEntry({
  id,
  title,
  artist,
  source,
  poster = "",
  copiedVideo,
  origin,
  transcript,
  tags,
  theme,
}) {
  const cues = buildKaraokeCues(transcript.words);

  if (cues.length === 0) {
    throw new Error("ElevenLabs returned no timed words for karaoke cues.");
  }

  const videoSource =
    source ||
    {
      type: "file",
      src: copiedVideo.publicSrc,
      mimeType: copiedVideo.mimeType,
    };

  return {
    id,
    title,
    artist,
    source: videoSource,
    origin: normaliseOrigin(origin),
    poster,
    loopDuration: cues[cues.length - 1].end,
    tags,
    theme: mergeTheme(theme),
    karaoke: {
      cues,
    },
    transcript: {
      languageCode: transcript.language_code || null,
      text: transcript.text || "",
    },
  };
}

function normaliseOrigin(origin) {
  if (!origin || typeof origin !== "object") return null;

  return {
    platform: textOr(origin.platform, "local").slice(0, 32),
    sourceId: textOr(origin.sourceId, "").slice(0, 120),
    url: textOr(origin.url, "").slice(0, 500),
  };
}

function getMimeTypeForPath(path) {
  return MIME_TYPES[extname(path).toLowerCase()] || "application/octet-stream";
}

function mergeTheme(theme) {
  const mergedTheme = { ...DEFAULT_THEME };

  for (const [key, value] of Object.entries(theme || {})) {
    if (typeof value === "string" && value.trim()) {
      mergedTheme[key] = value.trim();
    }
  }

  return mergedTheme;
}

function buildKaraokeCues(words) {
  const timedWords = Array.isArray(words)
    ? words
        .filter((word) => word.type !== "spacing")
        .map((word) => ({
          text: String(word.text || "").trim(),
          start: Number(word.start),
          end: Number(word.end),
        }))
        .filter((word) => word.text && Number.isFinite(word.start) && Number.isFinite(word.end))
    : [];

  const cues = [];
  let current = [];

  for (const word of timedWords) {
    const previous = current[current.length - 1];
    const hasPause = previous && word.start - previous.end > 0.75;
    const isLongLine = current.length >= 7;

    if (current.length > 0 && (hasPause || isLongLine)) {
      cues.push(wordsToCue(current));
      current = [];
    }

    current.push(word);
  }

  if (current.length > 0) cues.push(wordsToCue(current));
  return cues;
}

function wordsToCue(words) {
  return {
    start: words[0].start,
    end: words[words.length - 1].end,
    text: words.map((word) => word.text).join(" "),
    words,
  };
}

function slugifyTitle(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 72);
}

function textOr(value, fallback) {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

module.exports = {
  addVideoToLibrary,
  buildVideoEntry,
  copyVideoToPublic,
  getMimeTypeForPath,
  slugifyTitle,
};
