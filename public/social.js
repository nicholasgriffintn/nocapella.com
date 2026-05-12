const REACTION_ENDPOINT = "/api/reactions";
const SHARE_STORAGE_KEY = "nocapella:shared-videos";

export async function loadReactionCounts() {
  try {
    const response = await fetch(REACTION_ENDPOINT, { headers: { accept: "application/json" } });
    if (!response.ok) return {};

    const payload = await response.json();
    return payload && typeof payload.reactions === "object" ? payload.reactions : {};
  } catch {
    return {};
  }
}

export async function recordReaction(videoId, reaction) {
  const response = await fetch(REACTION_ENDPOINT, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      videoId,
      reaction,
    }),
  });

  if (!response.ok) {
    throw new Error(`Unable to record reaction: ${response.status}`);
  }

  return response.json();
}

export async function shareVideo(video) {
  const shareUrl = new URL(window.location.href);
  shareUrl.hash = video.id;

  const data = {
    title: video.title,
    text: `${video.title} by ${video.artist} on NoCapella`,
    url: shareUrl.toString(),
  };

  if (navigator.share) {
    await navigator.share(data);
    rememberSharedVideo(video.id);
    return true;
  }

  if (navigator.clipboard) {
    await navigator.clipboard.writeText(data.url);
    rememberSharedVideo(video.id);
    return true;
  }

  return false;
}

export function hasSharedVideo(videoId) {
  return readSharedVideos().has(videoId);
}

function rememberSharedVideo(videoId) {
  const sharedVideos = readSharedVideos();
  sharedVideos.add(videoId);

  try {
    window.localStorage.setItem(SHARE_STORAGE_KEY, JSON.stringify([...sharedVideos]));
  } catch {
    // Sharing must still succeed when local storage is unavailable.
  }
}

function readSharedVideos() {
  try {
    const raw = window.localStorage.getItem(SHARE_STORAGE_KEY);
    const values = JSON.parse(raw || "[]");

    return new Set(Array.isArray(values) ? values.filter((value) => typeof value === "string") : []);
  } catch {
    return new Set();
  }
}
