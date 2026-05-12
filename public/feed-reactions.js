import { hasSharedVideo, loadReactionCounts, recordReaction, shareVideo } from "./social.js";

const REACTION_LABELS = {
  love: "Cheer for this take",
  sing: "Join this chorus",
  share: "Share this take",
};

export function hydrateReactionCounts(cards) {
  loadReactionCounts().then((countsByVideo) => {
    for (const card of cards) {
      card.reactions.setCounts(countsByVideo[card.video.id] ?? {});
    }
  });
}

export function createReactionControls({ buttons, video }) {
  initialiseButtons(buttons, video.id);

  const controls = {
    attach() {
      for (const button of buttons) {
        button.addEventListener("click", () => handleReactionClick({ button, controls, video }));
      }
    },
    setCounts(counts) {
      for (const button of buttons) {
        const reaction = button.dataset.reaction;
        const count = Number.isInteger(counts[reaction]) ? counts[reaction] : 0;
        setButtonCount(button, count);
      }
    },
    bump(reaction) {
      const button = buttons.find((item) => item.dataset.reaction === reaction);
      if (!button) return;

      setButtonCount(button, Number(button.dataset.count || "0") + 1);
      button.classList.add("is-on");
    },
  };

  return controls;
}

async function handleReactionClick({ button, controls, video }) {
  const reaction = button.dataset.reaction;
  if (!reaction) return;

  if (reaction === "share") {
    let shared = false;

    try {
      shared = await shareVideo(video);
    } catch {
      return;
    }

    if (!shared) return;
  }

  controls.bump(reaction);

  try {
    const result = await recordReaction(video.id, reaction);
    controls.setCounts(result.reactions ?? {});
  } catch {
    setButtonCount(button, Math.max(0, Number(button.dataset.count || "1") - 1));
    button.classList.remove("is-on");
  }
}

function initialiseButtons(buttons, videoId) {
  for (const button of buttons) {
    const reaction = button.dataset.reaction;

    setButtonCount(button, 0);
    button.setAttribute("aria-label", REACTION_LABELS[reaction] ?? "React to video");

    if (reaction === "share" && hasSharedVideo(videoId)) {
      button.classList.add("is-on");
    }
  }
}

function setButtonCount(button, count) {
  button.dataset.count = String(count);
  button.querySelector(".action-count").textContent = compactCount(count);
}

function compactCount(count) {
  if (count >= 1000000) return `${Math.floor(count / 100000) / 10}m`;
  if (count >= 1000) return `${Math.floor(count / 100) / 10}k`;
  return String(count);
}
