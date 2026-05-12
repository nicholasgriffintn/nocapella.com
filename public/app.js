import { mountKaraokeFeed } from "./feed.js";
import { mountSongRequestForm } from "./song-requests.js";
import { shuffled } from "./arrays.js";
import { loadVideoLibrary } from "./video-data.js";

const elements = {
  feed: document.getElementById("feed"),
  status: document.getElementById("feed-status"),
  template: document.getElementById("video-card-template"),
  requestDialog: document.getElementById("request-dialog"),
  requestOpen: document.getElementById("request-open"),
  requestClose: document.getElementById("request-close"),
  requestForm: document.getElementById("request-form"),
  requestStatus: document.getElementById("request-status"),
};

function setStatus(message) {
  elements.status.textContent = message;
}

async function boot() {
  mountSongRequestForm({
    dialog: elements.requestDialog,
    openButton: elements.requestOpen,
    closeButton: elements.requestClose,
    form: elements.requestForm,
    status: elements.requestStatus,
  });

  try {
    const library = await loadVideoLibrary("/api/videos");

    if (library.videos.length === 0) {
      setStatus("No videos yet");
      elements.feed.innerHTML =
        '<p class="empty-feed">Add your first video with the ingest migration script.</p>';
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
        The karaoke feed could not load. Check the video database.
      </p>
    `;
    console.error(error);
  }
}

boot();
