#!/usr/bin/env node

const { readFile, rm } = require("node:fs/promises");
const { resolve } = require("node:path");
const { optionString, parseArgs, requiredOption } = require("./lib/cli");
const { transcribeVideo } = require("./lib/elevenlabs");
const { downloadTikTokMedia, getTikTokVideoId, isTikTokUrl } = require("./lib/tiktok");
const { downloadYouTubeMedia, getYouTubeVideoId, isYouTubeUrl } = require("./lib/youtube");
const {
  buildVideoEntry,
  createVideoMigration,
  copyVideoToPublic,
  getMimeTypeForPath,
  slugifyTitle,
} = require("./lib/videos");

async function main() {
  const { options, positionals } = parseArgs(process.argv.slice(2));
  const sourceInput = positionals[0] || "";
  const title = requiredOption(options, "title");
  const id = optionString(options, "id", slugifyTitle(title));
  const artist = optionString(options, "artist", "NoCapella");
  const modelId = optionString(options, "model", "scribe_v2");
  const languageCode = optionString(options, "language-code");
  const migrationsDirectory = resolve(optionString(options, "migrations-dir", "migrations"));
  const publicDirectory = resolve(optionString(options, "copy-to", "public/videos"));
  const tags = optionString(options, "tags", "karaoke")
    .split(",")
    .map((tag) => tag.trim().replace(/^#/, ""))
    .filter(Boolean)
    .slice(0, 4);
  const apiKey = process.env.ELEVENLABS_API_KEY;

  if (!sourceInput) {
    throw new Error(
      'Usage: pnpm video:add ./clip.mp4 --title "Song title" or pnpm video:add https://www.tiktok.com/@creator/video/... --title "Song title"'
    );
  }

  if (!apiKey) throw new Error("Set ELEVENLABS_API_KEY before running the ingestion script.");

  const source = await prepareSource(sourceInput, { id, publicDirectory, mimeType: options["mime-type"] });

  try {
    const file = {
      path: source.transcriptionPath,
      bytes: await readFile(source.transcriptionPath),
      mimeType: optionString(options, "mime-type", getMimeTypeForPath(source.transcriptionPath)),
    };

    console.log(`Transcribing ${source.transcriptionPath} with ElevenLabs ${modelId}...`);
    const transcript = await transcribeVideo({ apiKey, file, modelId, languageCode });
    const video = buildVideoEntry({
      id,
      title,
      artist,
      source: source.videoSource,
      poster: source.poster,
      copiedVideo: source.copiedVideo,
      origin: source.origin,
      transcript,
      tags,
      theme: {
        primary: optionString(options, "primary"),
        secondary: optionString(options, "secondary"),
        accent: optionString(options, "accent"),
        backdrop: optionString(options, "backdrop"),
        animation: optionString(options, "animation", "bounce"),
      },
    });

    const migrationPath = await createVideoMigration({ migrationsDirectory, video });
    console.log(`Created ${migrationPath} for ${title} as ${describeSource(video.source)}`);
  } finally {
    if (source.tempDirectory) {
      await rm(source.tempDirectory, { force: true, recursive: true });
    }
  }
}

async function prepareSource(sourceInput, { id, publicDirectory, mimeType }) {
  if (isYouTubeUrl(sourceInput)) {
    const youtubeId = getYouTubeVideoId(sourceInput);

    console.log(`Downloading YouTube video ${youtubeId} for transcription...`);
    const download = await downloadYouTubeMedia(sourceInput);

    return {
      transcriptionPath: download.sourcePath,
      tempDirectory: download.tempDirectory,
      videoSource: {
        type: "youtube",
        youtubeId,
      },
      poster: `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`,
      origin: {
        platform: "youtube",
        sourceId: youtubeId,
        url: sourceInput,
      },
    };
  }

  if (isTikTokUrl(sourceInput)) {
    const tiktokId = getTikTokVideoId(sourceInput);

    console.log(`Downloading TikTok video ${tiktokId} for transcription...`);
    const download = await downloadTikTokMedia(sourceInput);
    const copiedVideo = await copyVideoToPublic({
      sourcePath: download.sourcePath,
      publicDirectory,
      id,
    });

    return {
      transcriptionPath: download.sourcePath,
      tempDirectory: download.tempDirectory,
      copiedVideo: {
        ...copiedVideo,
        mimeType: typeof mimeType === "string" && mimeType.trim() ? mimeType.trim() : copiedVideo.mimeType,
      },
      poster: "",
      origin: {
        platform: "tiktok",
        sourceId: tiktokId,
        url: sourceInput,
      },
    };
  }

  const sourcePath = resolve(sourceInput);
  const copiedVideo = await copyVideoToPublic({ sourcePath, publicDirectory, id });

  return {
    transcriptionPath: sourcePath,
    copiedVideo: {
      ...copiedVideo,
      mimeType: typeof mimeType === "string" && mimeType.trim() ? mimeType.trim() : copiedVideo.mimeType,
    },
    poster: "",
    origin: {
      platform: "local",
      sourceId: "",
      url: "",
    },
  };
}

function describeSource(source) {
  if (source.type === "youtube") return `YouTube video ${source.youtubeId}`;
  return source.src;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
