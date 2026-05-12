#!/usr/bin/env node

const { readFile } = require("node:fs/promises");
const { resolve } = require("node:path");
const { optionString, parseArgs, requiredOption } = require("./lib/cli");
const { transcribeVideo } = require("./lib/elevenlabs");
const {
  addVideoToLibrary,
  buildVideoEntry,
  copyVideoToPublic,
  getMimeTypeForPath,
  slugifyTitle,
} = require("./lib/videos");

async function main() {
  const { options, positionals } = parseArgs(process.argv.slice(2));
  const sourcePath = resolve(positionals[0] || "");
  const title = requiredOption(options, "title");
  const id = optionString(options, "id", slugifyTitle(title));
  const artist = optionString(options, "artist", "NoCapella");
  const modelId = optionString(options, "model", "scribe_v2");
  const languageCode = optionString(options, "language-code");
  const libraryPath = resolve(optionString(options, "library", "public/videos.json"));
  const publicDirectory = resolve(optionString(options, "copy-to", "public/videos"));
  const tags = optionString(options, "tags", "karaoke")
    .split(",")
    .map((tag) => tag.trim().replace(/^#/, ""))
    .filter(Boolean)
    .slice(0, 4);
  const apiKey = process.env.ELEVENLABS_API_KEY;

  if (!positionals[0]) throw new Error("Usage: pnpm video:add ./clip.mp4 --title \"Song title\"");
  if (!apiKey) throw new Error("Set ELEVENLABS_API_KEY before running the ingestion script.");

  const file = {
    path: sourcePath,
    bytes: await readFile(sourcePath),
    mimeType: optionString(options, "mime-type", getMimeTypeForPath(sourcePath)),
  };

  console.log(`Transcribing ${sourcePath} with ElevenLabs ${modelId}...`);
  const transcript = await transcribeVideo({ apiKey, file, modelId, languageCode });
  const copiedVideo = await copyVideoToPublic({ sourcePath, publicDirectory, id });
  const video = buildVideoEntry({
    id,
    title,
    artist,
    copiedVideo,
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

  await addVideoToLibrary({ libraryPath, video });
  console.log(`Added ${title} to ${libraryPath} as ${video.source.src}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
