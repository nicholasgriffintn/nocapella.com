import { jsonResponse } from "./lib/http.js";
import { parseJson } from "./lib/json.js";

export async function handleVideosRequest(request, env) {
  if (!env.DB) {
    return jsonResponse({ error: "Video database is not configured." }, { status: 503 });
  }

  if (request.method !== "GET") {
    return jsonResponse(
      { error: "Method not allowed." },
      {
        status: 405,
        headers: { allow: "GET" },
      }
    );
  }

  return jsonResponse({ version: 1, videos: await getVideos(env.DB) });
}

async function getVideos(db) {
  const { results } = await db
    .prepare(
      `SELECT
        id,
        title,
        artist,
        source_type AS sourceType,
        source_src AS sourceSrc,
        source_mime_type AS sourceMimeType,
        source_youtube_id AS sourceYoutubeId,
        origin_platform AS originPlatform,
        origin_source_id AS originSourceId,
        origin_url AS originUrl,
        poster,
        loop_duration AS loopDuration,
        tags_json AS tagsJson,
        theme_json AS themeJson,
        karaoke_json AS karaokeJson
      FROM videos
      ORDER BY published_at DESC, title ASC`
    )
    .all();

  return (results ?? []).map(formatVideo).filter(Boolean);
}

function formatVideo(row) {
  const source = formatSource(row);
  const karaoke = parseJson(row.karaokeJson, null);

  if (!source || !karaoke || !Array.isArray(karaoke.cues)) return null;

  return {
    id: row.id,
    title: row.title,
    artist: row.artist,
    source,
    origin: {
      platform: row.originPlatform,
      sourceId: row.originSourceId,
      url: row.originUrl,
    },
    poster: row.poster,
    loopDuration: Number(row.loopDuration),
    tags: parseJson(row.tagsJson, []),
    theme: parseJson(row.themeJson, {}),
    karaoke,
  };
}

function formatSource(row) {
  if (row.sourceType === "youtube" && typeof row.sourceYoutubeId === "string") {
    return {
      type: "youtube",
      youtubeId: row.sourceYoutubeId,
    };
  }

  if (row.sourceType === "file" && typeof row.sourceSrc === "string") {
    return {
      type: "file",
      src: row.sourceSrc,
      mimeType: row.sourceMimeType || "",
    };
  }

  return null;
}
