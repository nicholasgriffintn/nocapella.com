const { execFile } = require("node:child_process");
const { mkdtemp, readdir } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { promisify } = require("node:util");

const execFileAsync = promisify(execFile);
const TIKTOK_HOSTS = new Set([
  "tiktok.com",
  "www.tiktok.com",
  "m.tiktok.com",
  "vm.tiktok.com",
  "vt.tiktok.com",
]);

function isTikTokUrl(value) {
  return getTikTokVideoId(value) !== "";
}

function getTikTokVideoId(value) {
  let url;

  try {
    url = new URL(value);
  } catch {
    return "";
  }

  const host = url.hostname.toLowerCase();
  if (!TIKTOK_HOSTS.has(host)) return "";

  const pathParts = url.pathname.split("/").filter(Boolean);
  const videoIndex = pathParts.indexOf("video");

  if (videoIndex >= 0) {
    return validTikTokId(pathParts[videoIndex + 1]);
  }

  if (host === "vm.tiktok.com" || host === "vt.tiktok.com") {
    return validTikTokId(pathParts[0]);
  }

  return "";
}

async function downloadTikTokMedia(url) {
  const tiktokId = getTikTokVideoId(url);

  if (!tiktokId) {
    throw new Error("Expected a tiktok.com, vm.tiktok.com, or vt.tiktok.com video URL.");
  }

  const tempDirectory = await mkdtemp(join(tmpdir(), "nocapella-tiktok-"));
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
    throw new Error(`Unable to download TikTok video with yt-dlp. ${detail}`.trim());
  }

  const files = await readdir(tempDirectory);
  const mediaFile = files.find((file) => file.startsWith("source."));

  if (!mediaFile) {
    throw new Error("yt-dlp completed but did not produce a media file.");
  }

  return {
    sourcePath: join(tempDirectory, mediaFile),
    tempDirectory,
    tiktokId,
  };
}

function validTikTokId(value) {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{5,80}$/.test(value) ? value : "";
}

module.exports = {
  downloadTikTokMedia,
  getTikTokVideoId,
  isTikTokUrl,
};
