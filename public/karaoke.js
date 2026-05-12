const YOUTUBE_API_SRC = "https://www.youtube.com/iframe_api";
const PLAYER_STATE = {
  PLAYING: 1,
  PAUSED: 2,
  ENDED: 0,
};
const BEEP_FREQUENCY = 880;
const BEEP_VOLUME = 0.28;

let youtubeApiPromise;
let playerIdCounter = 0;
let audioContext;

export function createKaraokeRenderer(stage) {
  const elements = {
    stage,
    now: stage.querySelector(".karaoke-now"),
    base: stage.querySelector(".karaoke-base"),
    fill: stage.querySelector(".karaoke-fill"),
    next: stage.querySelector(".karaoke-next"),
    wordSpans: [],
  };

  const state = {
    cues: [],
    media: null,
    sourceType: "file",
    loopDuration: 0,
    fallbackStartedAt: 0,
    lastCueIndex: -1,
    rafId: 0,
    youtubePlayer: null,
    playbackSession: 0,
    muted: false,
    active: false,
    lastSeconds: 0,
    beepedWords: new Set(),
  };

  function load({ cues, media, sourceType, loopDuration, theme }) {
    state.cues = cues;
    state.media = media;
    state.sourceType = sourceType;
    state.loopDuration = loopDuration;
    stage.style.setProperty("--karaoke-primary", theme.primary);
    stage.style.setProperty("--karaoke-secondary", theme.secondary);
    stage.style.setProperty("--karaoke-accent", theme.accent);

    resetLyrics();
  }

  function start() {
    state.playbackSession++;
    state.active = true;
    startSession(state.playbackSession, { reset: false });
  }

  function stop() {
    state.playbackSession++;
    state.active = false;
    state.youtubePlayer = null;
    cancelAnimationFrame(state.rafId);
    resetLyrics();
  }

  function pauseForMedia() {
    cancelAnimationFrame(state.rafId);
  }

  function restart() {
    state.playbackSession++;
    state.active = true;
    startSession(state.playbackSession, { reset: true });
  }

  function setMuted(muted) {
    state.muted = muted;
  }

  function startSession(session, { reset }) {
    if (state.sourceType === "youtube" && state.media?.src && !state.youtubePlayer) {
      attachYouTubePlayer(session);
    }

    if (reset) {
      resetLyrics();
      state.fallbackStartedAt = performance.now();
    } else {
      state.fallbackStartedAt = performance.now() - getSeconds() * 1000;
    }

    state.lastSeconds = getSeconds();
    state.beepedWords.clear();
    tick(session);
  }

  function attachYouTubePlayer(session) {
    if (!state.media?.id) {
      playerIdCounter++;
      state.media.id = `youtube-player-${playerIdCounter}`;
    }

    loadYouTubeApi().then(() => {
      if (session !== state.playbackSession || !state.active) return;

      state.youtubePlayer = new window.YT.Player(state.media.id, {
        events: {
          onStateChange(event) {
            if (session !== state.playbackSession || !state.active) return;
            if (event.data === PLAYER_STATE.PLAYING) startSession(session, { reset: false });
            if (event.data === PLAYER_STATE.PAUSED || event.data === PLAYER_STATE.ENDED) {
              pauseForMedia();
            }
          },
        },
      });
    });
  }

  function getSeconds() {
    if (state.sourceType === "youtube") {
      return getYouTubeSeconds();
    }

    if (state.media && Number.isFinite(state.media.currentTime)) {
      return state.media.currentTime;
    }

    return getFallbackSeconds();
  }

  function getYouTubeSeconds() {
    if (state.youtubePlayer && typeof state.youtubePlayer.getCurrentTime === "function") {
      const currentTime = state.youtubePlayer.getCurrentTime();
      if (Number.isFinite(currentTime)) return currentTime;
    }

    return getFallbackSeconds();
  }

  function getFallbackSeconds() {
    if (state.loopDuration <= 0) return 0;
    return ((performance.now() - state.fallbackStartedAt) / 1000) % state.loopDuration;
  }

  function findDisplayCue(seconds) {
    let cueIndex = -1;

    for (const [index, cue] of state.cues.entries()) {
      if (seconds < cue.start) break;
      cueIndex = index;
    }

    return cueIndex;
  }

  function buildWordSpans(cue) {
    elements.wordSpans = cue.words.map((word) => {
      const span = document.createElement("span");
      span.className = "karaoke-word";
      span.textContent = word.text;
      span.style.setProperty("--word-progress", "0%");
      return { span, word };
    });

    elements.base.replaceChildren(...elements.wordSpans.map(({ span }) => span));
    elements.fill.textContent = "";
  }

  function renderWordProgress(seconds) {
    for (const { span, word } of elements.wordSpans) {
      const progress = clamp((seconds - word.start) / (word.end - word.start), 0, 1);
      span.style.setProperty("--word-progress", `${progress * 100}%`);
      span.classList.toggle("is-active", progress > 0 && progress < 1);
      span.classList.toggle("is-sung", progress >= 1);
    }
  }

  function playCensorBeeps(cue, cueIndex, seconds) {
    if (!cue || state.muted) return;

    for (const [wordIndex, word] of cue.words.entries()) {
      const key = `${cueIndex}:${wordIndex}`;

      if (
        word.censored &&
        !state.beepedWords.has(key) &&
        seconds >= word.start &&
        seconds <= word.end + 0.08
      ) {
        state.beepedWords.add(key);
        playBeep(word.end - word.start);
      }
    }
  }

  function renderCue(cueIndex, seconds) {
    const cue = state.cues[cueIndex];
    const nextCue = state.cues[cueIndex + 1] ?? state.cues[0];

    elements.stage.classList.toggle("is-active", cueIndex >= 0);

    if (cueIndex !== state.lastCueIndex) {
      elements.now.classList.remove("is-entering", "is-swapping");
      void elements.now.offsetWidth;
      elements.now.classList.add(state.lastCueIndex >= 0 ? "is-swapping" : "is-entering");

      if (cue) {
        buildWordSpans(cue);
      } else {
        elements.wordSpans = [];
        elements.base.replaceChildren();
        elements.fill.textContent = "";
      }

      state.lastCueIndex = cueIndex;
    }

    elements.next.textContent = cue ? nextCue.text : "";
    if (cue) {
      renderWordProgress(seconds);
      playCensorBeeps(cue, cueIndex, seconds);
    }
  }

  function resetLyrics() {
    state.lastCueIndex = -1;
    elements.wordSpans = [];
    elements.stage.classList.remove("is-active");
    elements.now.classList.remove("is-entering", "is-swapping");
    elements.base.replaceChildren();
    elements.fill.textContent = "";
    elements.next.textContent = "";
    state.beepedWords.clear();
  }

  function tick(session) {
    if (session !== state.playbackSession || !state.active) return;

    cancelAnimationFrame(state.rafId);

    const seconds = getSeconds();
    if (seconds < state.lastSeconds) state.beepedWords.clear();

    renderCue(findDisplayCue(seconds), seconds);
    state.lastSeconds = seconds;
    state.rafId = requestAnimationFrame(() => tick(session));
  }

  return { load, start, stop, restart, setMuted };
}

function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve();
  if (youtubeApiPromise) return youtubeApiPromise;

  youtubeApiPromise = new Promise((resolve) => {
    const previousReady = window.onYouTubeIframeAPIReady;

    window.onYouTubeIframeAPIReady = () => {
      if (typeof previousReady === "function") previousReady();
      resolve();
    };

    const script = document.createElement("script");
    script.src = YOUTUBE_API_SRC;
    document.head.appendChild(script);
  });

  return youtubeApiPromise;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function playBeep(durationSeconds) {
  const context = getAudioContext();
  if (!context) return;

  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const duration = Math.max(0, durationSeconds);
  if (duration === 0) return;

  const start = context.currentTime;
  const end = start + duration;
  const attackSeconds = Math.min(0.01, duration / 3);
  const releaseSeconds = Math.min(0.03, duration / 3);

  oscillator.type = "sine";
  oscillator.frequency.value = BEEP_FREQUENCY;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(BEEP_VOLUME, start + attackSeconds);
  gain.gain.setValueAtTime(BEEP_VOLUME, Math.max(start + attackSeconds, end - releaseSeconds));
  gain.gain.linearRampToValueAtTime(0, end);

  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(start);
  oscillator.stop(end);
}

function getAudioContext() {
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) return null;

  audioContext ??= new AudioContextConstructor();
  if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
  return audioContext;
}
