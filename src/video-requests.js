import { jsonResponse, readJsonRequest } from "./lib/http.js";
import { boundedText, isHttpUrl } from "./lib/validation.js";

const MAX_TITLE_LENGTH = 160;
const MAX_ARTIST_LENGTH = 160;
const MAX_SOURCE_URL_LENGTH = 500;
const MAX_NOTES_LENGTH = 1000;

export async function handleVideoRequestsRequest(request, env) {
  if (!env.DB) {
    return jsonResponse({ error: "Song request database is not configured." }, { status: 503 });
  }

  if (request.method === "POST") {
    return createVideoRequest(request, env.DB);
  }

  return jsonResponse(
    { error: "Method not allowed." },
    {
      status: 405,
      headers: { allow: "POST" },
    }
  );
}

async function createVideoRequest(request, db) {
  const payload = await readJsonRequest(request);
  const result = parseVideoRequestPayload(payload);

  if (!result.ok) {
    return jsonResponse({ error: result.error }, { status: 400 });
  }

  const now = new Date().toISOString();
  const { title, artist, sourceUrl, notes } = result.value;
  const insert = await db
    .prepare(
      `INSERT INTO video_requests (title, artist, source_url, notes, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'pending', ?, ?)`
    )
    .bind(title, artist, sourceUrl, notes, now, now)
    .run();

  return jsonResponse(
    {
      request: {
        id: insert.meta?.last_row_id ?? null,
        title,
        artist,
        sourceUrl,
        status: "pending",
      },
    },
    { status: 201 }
  );
}

function parseVideoRequestPayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { ok: false, error: "Expected a JSON object." };
  }

  const title = boundedText(payload.title, MAX_TITLE_LENGTH);
  const artist = boundedText(payload.artist, MAX_ARTIST_LENGTH);
  const sourceUrl = boundedText(payload.sourceUrl, MAX_SOURCE_URL_LENGTH);
  const notes = boundedText(payload.notes, MAX_NOTES_LENGTH);

  if (!title) {
    return { ok: false, error: "Song title is required." };
  }

  if (payload.sourceUrl && !isHttpUrl(sourceUrl)) {
    return { ok: false, error: "Source URL must be a valid HTTP URL." };
  }

  return {
    ok: true,
    value: { title, artist, sourceUrl, notes },
  };
}
