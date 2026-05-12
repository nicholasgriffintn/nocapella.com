import { censorLyricText, censorLyricToken, isProfaneLyricToken } from "./profanity.js";

const DEFAULT_THEME = {
  primary: "#ff2f7d",
  secondary: "#ffe600",
  accent: "#34f5c5",
  backdrop: "#07070a",
  animation: "bounce",
};

const SOURCE_TYPES = new Set(["file", "youtube"]);
const ANIMATIONS = new Set(["bounce", "pulse", "strobe", "slide"]);

export async function loadVideoLibrary(url) {
  const response = await fetch(url, { headers: { accept: "application/json" } });

  if (!response.ok) {
    throw new Error(`Unable to load video library: ${response.status}`);
  }

  const payload = await response.json();
  const videos = Array.isArray(payload.videos)
    ? payload.videos.map(normaliseVideo).filter(Boolean)
    : [];

  return {
    version: Number.isInteger(payload.version) ? payload.version : 1,
    videos,
  };
}

function normaliseVideo(rawVideo, index) {
  if (!rawVideo || typeof rawVideo !== "object") return null;

  const source = normaliseSource(rawVideo.source);
  const cues = normaliseCues(rawVideo.karaoke?.cues);

  if (!source || cues.length === 0) return null;

  const title = textOr(rawVideo.title, `Karaoke take ${index + 1}`);
  const artist = textOr(rawVideo.artist, "NoCapella");
  const id = textOr(rawVideo.id, `${index}-${slug(title)}`);

  return {
    id,
    title,
    artist,
    source,
    origin: normaliseOrigin(rawVideo.origin, source),
    poster: typeof rawVideo.poster === "string" ? rawVideo.poster : "",
    loopDuration: finiteNumber(rawVideo.loopDuration, getLastCueEnd(cues)),
    tags: Array.isArray(rawVideo.tags) ? rawVideo.tags.map(String).slice(0, 4) : [],
    theme: normaliseTheme(rawVideo.theme),
    karaoke: { cues },
  };
}

function normaliseOrigin(origin, source) {
  if (origin && typeof origin === "object" && typeof origin.platform === "string") {
    return {
      platform: origin.platform.trim().toLowerCase().slice(0, 32),
      sourceId: typeof origin.sourceId === "string" ? origin.sourceId.slice(0, 120) : "",
      url: typeof origin.url === "string" ? origin.url.slice(0, 500) : "",
    };
  }

  return {
    platform: source.type,
    sourceId: "",
    url: "",
  };
}

function normaliseSource(source) {
  if (!source || typeof source !== "object") return null;
  if (!SOURCE_TYPES.has(source.type)) return null;

  if (source.type === "youtube" && typeof source.youtubeId === "string") {
    return { type: "youtube", youtubeId: source.youtubeId };
  }

  if (source.type === "file" && typeof source.src === "string") {
    return {
      type: "file",
      src: source.src,
      mimeType: typeof source.mimeType === "string" ? source.mimeType : "",
    };
  }

  return null;
}

function normaliseCues(cues) {
  if (!Array.isArray(cues)) return [];

  return cues
    .map((cue) => {
      const words = Array.isArray(cue.words)
        ? cue.words
            .map((word) => {
              const text = textOr(word.text, "");

              return {
                text: censorLyricToken(text),
                censored: isProfaneLyricToken(text),
                start: finiteNumber(word.start, 0),
                end: finiteNumber(word.end, 0),
              };
            })
            .filter((word) => word.text && word.end > word.start)
        : [];

      if (words.length === 0) return null;

      const start = finiteNumber(cue.start, words[0].start);
      const end = finiteNumber(cue.end, words[words.length - 1].end);

      return {
        start,
        end,
        text: censorLyricText(textOr(cue.text, words.map((word) => word.text).join(" "))),
        words,
      };
    })
    .filter(Boolean)
    .sort((left, right) => left.start - right.start);
}

function normaliseTheme(theme) {
  if (!theme || typeof theme !== "object") return DEFAULT_THEME;

  return {
    primary: cssColorOr(theme.primary, DEFAULT_THEME.primary),
    secondary: cssColorOr(theme.secondary, DEFAULT_THEME.secondary),
    accent: cssColorOr(theme.accent, DEFAULT_THEME.accent),
    backdrop: cssColorOr(theme.backdrop, DEFAULT_THEME.backdrop),
    animation: ANIMATIONS.has(theme.animation) ? theme.animation : DEFAULT_THEME.animation,
  };
}

function cssColorOr(value, fallback) {
  return typeof value === "string" && value.length <= 32 ? value : fallback;
}

function finiteNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function getLastCueEnd(cues) {
  const lastCue = cues[cues.length - 1];
  return lastCue ? lastCue.end : 0;
}

function textOr(value, fallback) {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function slug(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}
