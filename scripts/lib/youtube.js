const { execFile } = require("node:child_process");
const { mkdtemp, readdir } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { promisify } = require("node:util");

const execFileAsync = promisify(execFile);
const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"]);

function isYouTubeUrl(value) {
  return getYouTubeVideoId(value) !== "";
}

function getYouTubeVideoId(value) {
  let url;

  try {
    url = new URL(value);
  } catch {
    return "";
  }

  const host = url.hostname.toLowerCase();
  if (!YOUTUBE_HOSTS.has(host)) return "";

  if (host === "youtu.be") {
    return validVideoId(url.pathname.slice(1));
  }

  if (url.pathname.startsWith("/shorts/")) {
    return validVideoId(url.pathname.split("/")[2]);
  }

  if (url.pathname === "/watch") {
    return validVideoId(url.searchParams.get("v"));
  }

  if (url.pathname.startsWith("/embed/")) {
    return validVideoId(url.pathname.split("/")[2]);
  }

  return "";
}

async function downloadYouTubeMedia(url) {
  const videoId = getYouTubeVideoId(url);

  if (!videoId) {
    throw new Error("Expected a youtube.com, youtube.com/shorts, or youtu.be URL.");
  }

  const tempDirectory = await mkdtemp(join(tmpdir(), "nocapella-youtube-"));
  const outputTemplate = join(tempDirectory, "source.%(ext)s");

  try {
    await execFileAsync(
      "yt-dlp",
      [
        "--no-playlist",
        "--format",
        "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best",
        "--merge-output-format",
        "mp4",
        "--output",
        outputTemplate,
        url,
      ],
      { maxBuffer: 1024 * 1024 * 8 }
    );
  } catch (error) {
    const detail = error.stderr || error.message;
    throw new Error(`Unable to download YouTube video with yt-dlp. ${detail}`.trim());
  }

  const files = await readdir(tempDirectory);
  const mediaFile = files.find((file) => file.startsWith("source."));

  if (!mediaFile) {
    throw new Error("yt-dlp completed but did not produce a media file.");
  }

  return {
    sourcePath: join(tempDirectory, mediaFile),
    tempDirectory,
    videoId,
  };
}

function validVideoId(value) {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{6,20}$/.test(value) ? value : "";
}

module.exports = {
  downloadYouTubeMedia,
  getYouTubeVideoId,
  isYouTubeUrl,
};
