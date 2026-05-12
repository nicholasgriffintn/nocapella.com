const REQUEST_ENDPOINT = "/api/video-requests";

export function mountSongRequestForm({ dialog, openButton, closeButton, form, status }) {
  if (!dialog || !openButton || !closeButton || !form || !status) return;

  openButton.addEventListener("click", () => {
    status.textContent = "";
    dialog.showModal();
    form.elements.title.focus();
  });

  closeButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    await submitSongRequest({ dialog, form, status });
  });
}

async function submitSongRequest({ dialog, form, status }) {
  const submitButton = form.querySelector("button[type='submit']");
  submitButton.disabled = true;
  status.textContent = "Sending...";

  try {
    const response = await fetch(REQUEST_ENDPOINT, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        title: form.elements.title.value,
        artist: form.elements.artist.value,
        sourceUrl: form.elements.sourceUrl.value,
        notes: form.elements.notes.value,
      }),
    });
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(payload.error || `Request failed: ${response.status}`);
    }

    form.reset();
    status.textContent = "Request sent.";
    window.setTimeout(() => dialog.close(), 700);
  } catch (error) {
    status.textContent = error.message || "Request failed.";
  } finally {
    submitButton.disabled = false;
  }
}
