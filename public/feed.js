import { createReactionControls, hydrateReactionCounts } from "./feed-reactions.js";
import { createKaraokeRenderer } from "./karaoke.js";

const ACTIVE_THRESHOLD = 0.68;
const YOUTUBE_EMBED_BASE = "https://www.youtube.com/embed";

export function mountKaraokeFeed({ feed, template, videos, onActiveVideoChange }) {
  const cards = videos.map((video, index) => createVideoCard(template, video, index));
  const controllers = new Map(cards.map((card) => [card.element, card.controller]));
  let activeElement = null;
  let muted = false;

  feed.replaceChildren(...cards.map((card) => card.element));
  hydrateReactionCounts(cards);

  function activate(element) {
    if (activeElement === element) return;

    if (activeElement) {
      activeElement.classList.remove("is-active");
      controllers.get(activeElement)?.pause();
    }

    activeElement = element;
    activeElement.classList.add("is-active");
    controllers.get(activeElement)?.play({ muted });

    const index = cards.findIndex((card) => card.element === activeElement);
    if (index >= 0) onActiveVideoChange(videos[index], index);
  }

  function setMuted(nextMuted) {
    muted = nextMuted;
    for (const card of cards) {
      card.controller.setMuted(muted);
      card.element.classList.toggle("is-muted", muted);
    }
  }

  const observer = new IntersectionObserver(
    (entries) => {
      const visibleEntry = entries
        .filter((entry) => entry.isIntersecting)
        .sort((left, right) => right.intersectionRatio - left.intersectionRatio)[0];

      if (visibleEntry && visibleEntry.intersectionRatio >= ACTIVE_THRESHOLD) {
        activate(visibleEntry.target);
      }
    },
    { threshold: [0.2, ACTIVE_THRESHOLD, 0.9] }
  );

  for (const card of cards) {
    observer.observe(card.element);

    card.controller.onToggleMute(() => {
      setMuted(!muted);
      controllers.get(activeElement)?.play({ muted });
    });
  }

  setMuted(muted);
  activate(cards[0].element);
}

function createVideoCard(template, video, index) {
  const element = template.content.firstElementChild.cloneNode(true);
  const frame = element.querySelector(".video-frame");
  const mediaSlot = element.querySelector(".media-slot");
  const fallback = element.querySelector(".media-fallback");
  const fallbackDetail = fallback.querySelector("span");
  const title = element.querySelector(".video-title");
  const meta = element.querySelector(".video-meta");
  const eyebrow = element.querySelector(".eyebrow");
  const tags = element.querySelector(".video-tags");
  const muteToggle = element.querySelector(".mute-toggle");
  const replayButton = element.querySelector(".replay-button");
  const reactionButtons = [...element.querySelectorAll(".reaction-button")];
  const reactions = createReactionControls({ buttons: reactionButtons, video });
  const renderer = createKaraokeRenderer(element.querySelector(".karaoke-stage"));
  const media = createMedia(video);

  element.dataset.videoId = video.id;
  frame.dataset.animation = video.theme.animation;
  frame.style.setProperty("--video-primary", video.theme.primary);
  frame.style.setProperty("--video-secondary", video.theme.secondary);
  frame.style.setProperty("--video-accent", video.theme.accent);
  frame.style.setProperty("--video-backdrop", video.theme.backdrop);
  title.textContent = video.title;
  title.title = video.title;
  meta.textContent = `${video.artist} / ${formatDuration(video.loopDuration)} / ${platformLabel(video.origin.platform)}`;
  eyebrow.textContent = index === 0 ? "Tonight's opener" : `Take ${index + 1}`;
  tags.replaceChildren(...video.tags.map(createTag));

  if (media.element) {
    mediaSlot.append(media.element);
    renderer.load({
      cues: video.karaoke.cues,
      media: media.element,
      sourceType: video.source.type,
      loopDuration: video.loopDuration,
      theme: video.theme,
    });
  } else {
    fallback.hidden = false;
    fallbackDetail.textContent = media.error;
  }

  muteToggle.addEventListener("click", () => controller.toggleMute());
  replayButton.addEventListener("click", () => controller.replay());

  const controller = {
    muted: true,
    needsRestart: false,
    toggleMuteHandler: null,
    onToggleMute(handler) {
      controller.toggleMuteHandler = handler;
    },
    toggleMute() {
      controller.toggleMuteHandler?.();
    },
    setMuted(nextMuted) {
      controller.muted = nextMuted;
      muteToggle.classList.toggle("is-on", !nextMuted);
      muteToggle.setAttribute("aria-pressed", String(!nextMuted));
      muteToggle.setAttribute("aria-label", nextMuted ? "Turn sound on" : "Turn sound off");
      media.setMuted(nextMuted);
      renderer.setMuted(nextMuted);
    },
    replay() {
      media.replay();
      renderer.restart();
      controller.needsRestart = false;
    },
    play({ muted }) {
      controller.setMuted(muted);

      if (controller.needsRestart) {
        media.replay();
        renderer.restart();
        controller.needsRestart = false;
      } else {
        const playback = media.play();

        if (playback?.restarted) {
          renderer.restart();
        } else {
          renderer.start();
        }
      }
    },
    pause() {
      media.pause();
      renderer.stop();
      controller.needsRestart = true;
    },
  };

  reactions.attach();
  return { element, controller, video, reactions };
}

function createMedia(video) {
  if (video.source.type === "youtube") {
    const iframe = document.createElement("iframe");
    let currentMuted = false;

    iframe.className = "video-media";
    iframe.title = `${video.title} video`;
    iframe.allow = "autoplay; encrypted-media; picture-in-picture";
    iframe.allowFullscreen = true;

    return {
      element: iframe,
      setMuted(muted) {
        if (currentMuted === muted) return;
        currentMuted = muted;
        postYouTubeCommand(iframe, currentMuted ? "mute" : "unMute");
      },
      play() {
        if (!iframe.hasAttribute("src")) {
          iframe.src = buildYouTubeUrl(video.source.youtubeId, currentMuted);
          return { restarted: true };
        }

        postYouTubeCommand(iframe, currentMuted ? "mute" : "unMute");
        postYouTubeCommand(iframe, "playVideo");
        return { restarted: false };
      },
      pause() {
        postYouTubeCommand(iframe, "pauseVideo");
        iframe.removeAttribute("src");
      },
      replay() {
        iframe.src = buildYouTubeUrl(video.source.youtubeId, currentMuted);
        return { restarted: true };
      },
    };
  }

  if (video.source.type === "file") {
    const videoElement = document.createElement("video");
    videoElement.className = "video-media";
    videoElement.loop = true;
    videoElement.playsInline = true;
    videoElement.preload = "metadata";
    videoElement.poster = video.poster;

    if (video.source.mimeType) {
      const source = document.createElement("source");
      source.src = video.source.src;
      source.type = video.source.mimeType;
      videoElement.append(source);
    } else {
      videoElement.src = video.source.src;
    }

    return {
      element: videoElement,
      setMuted(muted) {
        videoElement.muted = muted;
      },
      play() {
        videoElement.play().catch(() => {});
        return { restarted: false };
      },
      pause() {
        videoElement.pause();
        videoElement.currentTime = 0;
      },
      replay() {
        videoElement.currentTime = 0;
        videoElement.play().catch(() => {});
        return { restarted: true };
      },
    };
  }

  return {
    element: null,
    error: "Unsupported video source.",
    setMuted() {},
    play() {
      return { restarted: false };
    },
    pause() {},
    replay() {},
  };
}

function buildYouTubeUrl(videoId, muted) {
  const params = new URLSearchParams({
    autoplay: "1",
    mute: muted ? "1" : "0",
    playsinline: "1",
    controls: "0",
    loop: "1",
    playlist: videoId,
    rel: "0",
    enablejsapi: "1",
    origin: window.location.origin,
  });

  return `${YOUTUBE_EMBED_BASE}/${encodeURIComponent(videoId)}?${params}`;
}

function postYouTubeCommand(iframe, command) {
  if (!iframe.contentWindow) return;

  iframe.contentWindow.postMessage(
    JSON.stringify({
      event: "command",
      func: command,
      args: [],
    }),
    "https://www.youtube.com"
  );
}

function createTag(tag) {
  const element = document.createElement("span");
  element.className = "video-tag";
  element.textContent = `#${tag}`;
  return element;
}

function formatDuration(seconds) {
  const safeSeconds = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = String(safeSeconds % 60).padStart(2, "0");
  return `${minutes}:${remainingSeconds}`;
}

function platformLabel(platform) {
  if (platform === "youtube") return "YouTube";
  if (platform === "tiktok") return "TikTok";
  return "Original";
}
