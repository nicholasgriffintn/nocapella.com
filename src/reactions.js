import { jsonResponse, readJsonRequest } from "./lib/http.js";
import { normalizeWhitespace } from "./lib/strings.js";

const VALID_REACTIONS = new Set(["love", "sing", "share"]);
const MAX_VIDEO_ID_LENGTH = 100;

export async function handleReactionsRequest(request, env) {
  if (!env.DB) {
    return jsonResponse({ error: "Reaction database is not configured." }, { status: 503 });
  }

  if (request.method === "GET") {
    return jsonResponse({ reactions: await getReactionCounts(env.DB) });
  }

  if (request.method === "POST") {
    return createReaction(request, env.DB);
  }

  return jsonResponse(
    { error: "Method not allowed." },
    {
      status: 405,
      headers: { allow: "GET, POST" },
    }
  );
}

async function createReaction(request, db) {
  const payload = await readJsonRequest(request);
  const result = parseReactionPayload(payload);

  if (!result.ok) {
    return jsonResponse({ error: result.error }, { status: 400 });
  }

  await db
    .prepare(
      `INSERT INTO video_reactions (video_id, reaction, count, updated_at)
        VALUES (?, ?, 1, ?)
        ON CONFLICT(video_id, reaction)
        DO UPDATE SET
          count = count + 1,
          updated_at = excluded.updated_at`
    )
    .bind(result.value.videoId, result.value.reaction, new Date().toISOString())
    .run();

  return jsonResponse(
    {
      videoId: result.value.videoId,
      reactions: await getVideoReactionCounts(db, result.value.videoId),
    },
    { status: 201 }
  );
}

async function getReactionCounts(db) {
  const { results } = await db
    .prepare(
      `SELECT video_id AS videoId, reaction, count
      FROM video_reactions
      ORDER BY video_id ASC, reaction ASC`
    )
    .all();

  return formatReactionCounts(results ?? []);
}

async function getVideoReactionCounts(db, videoId) {
  const { results } = await db
    .prepare(
      `SELECT video_id AS videoId, reaction, count
      FROM video_reactions
      WHERE video_id = ?`
    )
    .bind(videoId)
    .all();

  return formatReactionCounts(results ?? [])[videoId] ?? emptyReactionCounts();
}

function parseReactionPayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { ok: false, error: "Expected a JSON object." };
  }

  const videoId = parseVideoId(payload.videoId);
  const reaction = parseReaction(payload.reaction);

  if (!videoId) {
    return { ok: false, error: "Video ID is invalid." };
  }

  if (!reaction) {
    return { ok: false, error: "Reaction is invalid." };
  }

  return {
    ok: true,
    value: { videoId, reaction },
  };
}

function parseVideoId(value) {
  if (typeof value !== "string") return null;

  const videoId = normalizeWhitespace(value);

  if (
    videoId.length < 1 ||
    videoId.length > MAX_VIDEO_ID_LENGTH ||
    !/^[a-z0-9_-]+$/i.test(videoId)
  ) {
    return null;
  }

  return videoId;
}

function parseReaction(value) {
  return typeof value === "string" && VALID_REACTIONS.has(value) ? value : null;
}

function formatReactionCounts(rows) {
  const counts = {};

  for (const row of rows) {
    const videoId = typeof row.videoId === "string" ? row.videoId : "";
    const reaction = typeof row.reaction === "string" ? row.reaction : "";

    if (!videoId || !VALID_REACTIONS.has(reaction)) continue;

    counts[videoId] ??= emptyReactionCounts();
    counts[videoId][reaction] = Number.isInteger(row.count) ? row.count : 0;
  }

  return counts;
}

function emptyReactionCounts() {
  return {
    love: 0,
    sing: 0,
    share: 0,
  };
}
