import { mountKaraokeFeed } from "./feed.js";
import { shuffled } from "./arrays.js";
import { loadVideoLibrary } from "./video-data.js";

const elements = {
  feed: document.getElementById("feed"),
  status: document.getElementById("feed-status"),
  template: document.getElementById("video-card-template"),
};

function setStatus(message) {
  elements.status.textContent = message;
}

async function boot() {
  try {
    const library = await loadVideoLibrary("/videos.json");

    if (library.videos.length === 0) {
      setStatus("No videos yet");
      elements.feed.innerHTML = '<p class="empty-feed">Add your first video with the ingest script.</p>';
      return;
    }

    const videos = shuffled(library.videos);

    mountKaraokeFeed({
      feed: elements.feed,
      template: elements.template,
      videos,
      onActiveVideoChange(video, index) {
        setStatus(`${index + 1}/${videos.length} - ${video.title}`);
      },
    });
  } catch (error) {
    setStatus("Feed failed");
    elements.feed.innerHTML = `
      <p class="empty-feed">
        The karaoke feed could not load. Check public/videos.json.
      </p>
    `;
    console.error(error);
  }
}

boot();
