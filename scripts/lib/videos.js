const { copyFile, mkdir, readdir, writeFile } = require("node:fs/promises");
const { extname, join } = require("node:path");
const { sqlNumber, sqlString } = require("./sql");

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

async function createVideoMigration({ migrationsDirectory, video }) {
  await mkdir(migrationsDirectory, { recursive: true });

  const fileName = `${await nextMigrationNumber(migrationsDirectory)}_add_video_${slugifyTitle(video.id)}.sql`;
  const migrationPath = join(migrationsDirectory, fileName);

  await writeFile(migrationPath, `${buildVideoUpsertSql(video)}\n`);
  return migrationPath;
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
  if (!origin || typeof origin !== "object") {
    return {
      platform: "local",
      sourceId: "",
      url: "",
    };
  }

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

async function nextMigrationNumber(migrationsDirectory) {
  const entries = await readdir(migrationsDirectory, { withFileTypes: true });
  const numbers = entries
    .filter((entry) => entry.isFile())
    .map((entry) => /^(\d+)_/.exec(entry.name)?.[1])
    .filter(Boolean)
    .map(Number);

  return String(Math.max(0, ...numbers) + 1).padStart(4, "0");
}

function buildVideoUpsertSql(video) {
  const source = video.source || {};
  const origin = normaliseOrigin(video.origin);
  const values = [
    video.id,
    video.title,
    video.artist,
    source.type,
    source.src || null,
    source.mimeType || null,
    source.youtubeId || null,
    origin.platform,
    origin.sourceId,
    origin.url,
    video.poster || "",
    sqlNumber(video.loopDuration),
    JSON.stringify(video.tags || []),
    JSON.stringify(video.theme || DEFAULT_THEME),
    JSON.stringify(video.karaoke || { cues: [] }),
    video.transcript?.languageCode || null,
    video.transcript?.text || "",
  ];

  return `INSERT INTO videos (
  id,
  title,
  artist,
  source_type,
  source_src,
  source_mime_type,
  source_youtube_id,
  origin_platform,
  origin_source_id,
  origin_url,
  poster,
  loop_duration,
  tags_json,
  theme_json,
  karaoke_json,
  transcript_language_code,
  transcript_text,
  created_at,
  updated_at,
  published_at
) VALUES (
  ${values
    .map((value, index) => (index === 11 ? value : sqlString(value)))
    .join(",\n  ")},
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT(id) DO UPDATE SET
  title = excluded.title,
  artist = excluded.artist,
  source_type = excluded.source_type,
  source_src = excluded.source_src,
  source_mime_type = excluded.source_mime_type,
  source_youtube_id = excluded.source_youtube_id,
  origin_platform = excluded.origin_platform,
  origin_source_id = excluded.origin_source_id,
  origin_url = excluded.origin_url,
  poster = excluded.poster,
  loop_duration = excluded.loop_duration,
  tags_json = excluded.tags_json,
  theme_json = excluded.theme_json,
  karaoke_json = excluded.karaoke_json,
  transcript_language_code = excluded.transcript_language_code,
  transcript_text = excluded.transcript_text,
  updated_at = excluded.updated_at,
  published_at = excluded.published_at;`;
}

function textOr(value, fallback) {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

module.exports = {
  buildVideoUpsertSql,
  buildVideoEntry,
  copyVideoToPublic,
  createVideoMigration,
  getMimeTypeForPath,
  slugifyTitle,
};
