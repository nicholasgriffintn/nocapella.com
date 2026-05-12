const PROFANITY_WORDS = new Set([
  "arse",
  "ass",
  "asshole",
  "bastard",
  "bitch",
  "bollocks",
  "bullshit",
  "cock",
  "crap",
  "cunt",
  "damn",
  "dick",
  "dickhead",
  "fuck",
  "fucker",
  "fucking",
  "motherfucker",
  "motherfucking",
  "nigga",
  "nigger",
  "piss",
  "pussy",
  "shit",
  "shitty",
  "slut",
  "twat",
  "wank",
  "wanker",
  "whore",
]);

const CENSOR_TEXT = "****";

export function censorLyricText(value) {
  return tokenizeLyric(value)
    .map((part) => (isProfaneLyricToken(part) ? censorLyricToken(part) : part))
    .join("");
}

export function censorLyricToken(value) {
  if (!isProfaneLyricToken(value)) return value;

  const match = String(value).match(/^([^a-z0-9]*)(.*?)([^a-z0-9]*)$/i);
  if (!match) return CENSOR_TEXT;

  return `${match[1]}${CENSOR_TEXT}${match[3]}`;
}

export function isProfaneLyricToken(value) {
  const normalised = normaliseLyricToken(value);
  return normalised ? PROFANITY_WORDS.has(normalised) : false;
}

function tokenizeLyric(value) {
  return String(value).match(/[a-z0-9']+|[^a-z0-9']+/gi) ?? [];
}

function normaliseLyricToken(value) {
  return String(value)
    .toLowerCase()
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, "")
    .replace(/['’]/g, "");
}
