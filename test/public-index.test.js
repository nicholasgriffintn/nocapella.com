const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");

const html = readFileSync("public/index.html", "utf8");
const css = readFileSync("public/styles.css", "utf8");
const app = readFileSync("public/app.js", "utf8");
const arrays = readFileSync("public/arrays.js", "utf8");
const feed = readFileSync("public/feed.js", "utf8");
const feedReactions = readFileSync("public/feed-reactions.js", "utf8");
const songRequests = readFileSync("public/song-requests.js", "utf8");
const social = readFileSync("public/social.js", "utf8");
const profanity = readFileSync("public/profanity.js", "utf8");
const videoData = readFileSync("public/video-data.js", "utf8");
const karaoke = readFileSync("public/karaoke.js", "utf8");
const addVideo = readFileSync("scripts/add-video.js", "utf8");
const elevenlabs = readFileSync("scripts/lib/elevenlabs.js", "utf8");
const scriptVideos = readFileSync("scripts/lib/videos.js", "utf8");
const scriptSql = readFileSync("scripts/lib/sql.js", "utf8");
const tiktokScript = readFileSync("scripts/lib/tiktok.js", "utf8");
const youtubeScript = readFileSync("scripts/lib/youtube.js", "utf8");
const migration = readFileSync("migrations/0002_create_videos_and_requests.sql", "utf8");
const { getTikTokVideoId, isTikTokUrl } = require("../scripts/lib/tiktok");
const { getYouTubeVideoId, isYouTubeUrl } = require("../scripts/lib/youtube");
const reactions = readFileSync("src/reactions.js", "utf8");
const validation = readFileSync("src/lib/validation.js", "utf8");
const videoRequests = readFileSync("src/video-requests.js", "utf8");
const videosApi = readFileSync("src/videos.js", "utf8");
const worker = readFileSync("src/worker.js", "utf8");

test("public page is a module-driven karaoke feed shell", () => {
  assert.match(html, /<main class="feed" id="feed"/);
  assert.match(html, /id="video-card-template"/);
  assert.match(html, /<script type="module" src="\/app\.js"><\/script>/);
  assert.match(html, /<link rel="preload" as="fetch" href="\/api\/videos"/);
  assert.match(html, /id="request-dialog"/);
  assert.doesNotMatch(html, /puzzle-grid/);
  assert.doesNotMatch(html, /leaderboard-list/);
  assert.doesNotMatch(html, /player-identity\.js/);
});

test("feed code loads only configured videos from the API", () => {
  assert.match(app, /loadVideoLibrary\("\/api\/videos"\)/);
  assert.match(app, /import \{ shuffled \} from "\.\/arrays\.js"/);
  assert.match(app, /const videos = shuffled\(library\.videos\)/);
  assert.match(arrays, /export function shuffled\(items\)/);
  assert.match(arrays, /const copy = \[\.\.\.items\]/);
  assert.match(arrays, /Math\.floor\(Math\.random\(\) \* \(index \+ 1\)\)/);
  assert.match(feed, /createVideoCard\(template, video, index\)/);
  assert.match(feed, /IntersectionObserver/);
  assert.match(feed, /let muted = false/);
  assert.match(css, /scroll-snap-type: y mandatory/);
  assert.doesNotMatch(feed, /fetch\('\/api\/leaderboard'\)/);
  assert.match(videoData, /SOURCE_TYPES = new Set\(\["file", "youtube"\]\)/);
});

test("inactive feed videos pause instead of continuing underneath the next card", () => {
  assert.match(feed, /controllers\.get\(activeElement\)\?\.pause\(\)/);
  assert.match(feed, /postYouTubeCommand\(iframe, "pauseVideo"\)/);
  assert.match(feed, /iframe\.removeAttribute\("src"\)/);
  assert.match(feed, /videoElement\.pause\(\)/);
  assert.match(feed, /videoElement\.currentTime = 0/);
});

test("reloaded feed videos restart karaoke from the beginning", () => {
  assert.match(feed, /needsRestart: false/);
  assert.match(feed, /controller\.needsRestart = true/);
  assert.match(feed, /if \(controller\.needsRestart\) \{\s*media\.replay\(\);\s*renderer\.restart\(\);/);
  assert.match(feed, /const playback = media\.play\(\)/);
  assert.match(feed, /if \(playback\?\.restarted\) \{\s*renderer\.restart\(\);/);
  assert.match(feed, /if \(!iframe\.hasAttribute\("src"\)\)/);
  assert.match(feed, /return \{ restarted: true \}/);
  assert.match(karaoke, /state\.playbackSession\+\+/);
  assert.match(karaoke, /startSession\(state\.playbackSession, \{ reset: true \}\)/);
  assert.match(karaoke, /resetLyrics\(\);\s*state\.fallbackStartedAt = performance\.now\(\);/);
  assert.match(karaoke, /if \(session !== state\.playbackSession \|\| !state\.active\) return;/);
});

test("YouTube pause events keep karaoke lyrics ready for resume", () => {
  assert.match(karaoke, /function pauseForMedia\(\) \{\s*cancelAnimationFrame\(state\.rafId\);\s*\}/);
  assert.match(karaoke, /event\.data === PLAYER_STATE\.PLAYING\) startSession\(session, \{ reset: false \}\)/);
  assert.match(
    karaoke,
    /event\.data === PLAYER_STATE\.PAUSED \|\| event\.data === PLAYER_STATE\.ENDED\) \{\s*pauseForMedia\(\);/
  );
});

test("demo video entry keeps synced karaoke cues and theme configuration", () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS videos/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS video_requests/);
  assert.match(migration, /'i-said-ooh'/);
  assert.match(migration, /'youtube'/);
  assert.match(migration, /'Eune-z_Zjww'/);
  assert.match(migration, /"animation":"bounce"/);
  assert.match(migration, /"text":"I"/);
  assert.match(migration, /"text":"start\?"/);
});

test("karaoke renderer accepts per-video media, cues, and colours", () => {
  assert.match(karaoke, /export function createKaraokeRenderer/);
  assert.match(karaoke, /stage\.style\.setProperty\("--karaoke-primary", theme\.primary\)/);
  assert.match(karaoke, /getCurrentTime/);
  assert.match(karaoke, /state\.media\.currentTime/);
  assert.match(karaoke, /state\.sourceType === "youtube" && state\.media\?\.src/);
  assert.match(karaoke, /https:\/\/www\.youtube\.com\/iframe_api/);
  assert.match(karaoke, /--word-progress/);
  assert.match(css, /\.karaoke-stage/);
  assert.match(css, /animation: lyricRise/);
  assert.match(css, /animation: lyricSwap/);
  assert.match(css, /animation: lyricPulse/);
});

test("karaoke censors profane words and plays timed beeps", () => {
  assert.match(videoData, /import \{ censorLyricText, censorLyricToken, isProfaneLyricToken \}/);
  assert.match(videoData, /text: censorLyricToken\(text\)/);
  assert.match(videoData, /censored: isProfaneLyricToken\(text\)/);
  assert.match(videoData, /text: censorLyricText\(/);
  assert.match(profanity, /const CENSOR_TEXT = "\*\*\*\*"/);
  assert.match(profanity, /export function censorLyricToken/);
  assert.match(profanity, /PROFANITY_WORDS = new Set/);
  assert.match(karaoke, /word\.censored/);
  assert.match(karaoke, /playBeep\(word\.end - word\.start\)/);
  assert.match(karaoke, /window\.AudioContext \|\| window\.webkitAudioContext/);
  assert.match(feed, /renderer\.setMuted\(nextMuted\)/);
});

test("feed UI preserves vertical short-form framing and motion variants", () => {
  assert.match(css, /scroll-snap-type: y mandatory/);
  assert.match(css, /width: min\(100vw, 56\.25dvh\)/);
  assert.match(css, /height: 100dvh/);
  assert.match(css, /aspect-ratio: 9\/16/);
  assert.match(css, /data-animation="strobe"/);
  assert.match(css, /data-animation="slide"/);
  assert.match(css, /prefers-reduced-motion/);
});

test("long video titles are constrained in the mobile feed", () => {
  assert.match(feed, /title\.title = video\.title/);
  assert.match(css, /\.video-title \{[\s\S]*overflow: hidden/);
  assert.match(css, /\.video-title \{[\s\S]*overflow-wrap: anywhere/);
  assert.match(css, /\.video-title \{[\s\S]*-webkit-line-clamp: 3/);
  assert.match(css, /@media \(max-width: 480px\) \{[\s\S]*\.video-title \{[\s\S]*-webkit-line-clamp: 2/);
});

test("add-video script calls ElevenLabs and creates video migrations", () => {
  assert.match(addVideo, /ELEVENLABS_API_KEY/);
  assert.match(addVideo, /pnpm video:add \.\/clip\.mp4 --title/);
  assert.match(addVideo, /isYouTubeUrl\(sourceInput\)/);
  assert.match(addVideo, /isTikTokUrl\(sourceInput\)/);
  assert.match(addVideo, /type: "youtube"/);
  assert.match(addVideo, /youtubeId/);
  assert.match(addVideo, /platform: "tiktok"/);
  assert.match(elevenlabs, /https:\/\/api\.elevenlabs\.io\/v1\/speech-to-text/);
  assert.match(elevenlabs, /form\.append\("model_id", modelId\)/);
  assert.match(elevenlabs, /form\.append\("file", blob/);
  assert.match(elevenlabs, /"xi-api-key": apiKey/);
  assert.match(scriptVideos, /copyVideoToPublic/);
  assert.match(scriptVideos, /createVideoMigration/);
  assert.match(scriptVideos, /buildVideoUpsertSql/);
  assert.match(scriptSql, /replaceAll\("'", "''"\)/);
  assert.match(scriptVideos, /buildKaraokeCues/);
  assert.match(scriptVideos, /word\.type !== "spacing"/);
  assert.match(scriptVideos, /origin: normaliseOrigin\(origin\)/);
  assert.doesNotMatch(scriptVideos, /public\/videos\.json/);
});

test("YouTube ingestion validates Shorts URLs and shells out safely", () => {
  assert.equal(getYouTubeVideoId("https://www.youtube.com/shorts/gqhO7zL2E78"), "gqhO7zL2E78");
  assert.equal(getYouTubeVideoId("https://youtu.be/gqhO7zL2E78"), "gqhO7zL2E78");
  assert.equal(isYouTubeUrl("https://example.com/shorts/gqhO7zL2E78"), false);
  assert.match(youtubeScript, /execFileAsync\(\s*"yt-dlp"/);
  assert.match(youtubeScript, /"--no-playlist"/);
  assert.doesNotMatch(youtubeScript, /exec\(/);
});

test("TikTok ingestion validates video URLs and shells out safely", () => {
  assert.equal(
    getTikTokVideoId("https://www.tiktok.com/@nocapella/video/7352143699876543210"),
    "7352143699876543210"
  );
  assert.equal(getTikTokVideoId("https://vm.tiktok.com/ZGe123abc/"), "ZGe123abc");
  assert.equal(isTikTokUrl("https://example.com/@nocapella/video/7352143699876543210"), false);
  assert.match(tiktokScript, /execFileAsync\(\s*"yt-dlp"/);
  assert.match(tiktokScript, /"--no-playlist"/);
  assert.doesNotMatch(tiktokScript, /exec\(/);
});

test("feed exposes persisted social reactions without blocking playback", () => {
  assert.match(html, /data-reaction="love"/);
  assert.match(html, /data-reaction="sing"/);
  assert.match(html, /data-reaction="share"/);
  assert.match(feed, /hydrateReactionCounts\(cards\)/);
  assert.match(feedReactions, /loadReactionCounts\(\)\.then/);
  assert.match(feedReactions, /recordReaction\(video\.id, reaction\)/);
  assert.match(feedReactions, /shareVideo\(video\)/);
  assert.match(social, /const REACTION_ENDPOINT = "\/api\/reactions"/);
  assert.match(social, /navigator\.share/);
  assert.match(social, /navigator\.clipboard\.writeText/);
});

test("song request UI posts suggestions without blocking the feed", () => {
  assert.match(app, /mountSongRequestForm/);
  assert.match(songRequests, /const REQUEST_ENDPOINT = "\/api\/video-requests"/);
  assert.match(songRequests, /method: "POST"/);
  assert.match(songRequests, /sourceUrl: form\.elements\.sourceUrl\.value/);
  assert.match(songRequests, /status\.textContent = "Request sent\."/);
});

test("worker serves database-backed video APIs before static assets", () => {
  assert.match(worker, /url\.pathname === "\/api\/reactions"/);
  assert.match(worker, /handleReactionsRequest\(request, env\)/);
  assert.match(worker, /url\.pathname === "\/api\/videos"/);
  assert.match(worker, /handleVideosRequest\(request, env\)/);
  assert.match(worker, /url\.pathname === "\/api\/video-requests"/);
  assert.match(worker, /handleVideoRequestsRequest\(request, env\)/);
  assert.match(worker, /env\.ASSETS\.fetch\(request\)/);
  assert.doesNotMatch(worker, /leaderboard/i);
});

test("reaction API validates aggregate social writes", () => {
  assert.match(reactions, /const VALID_REACTIONS = new Set\(\["love", "sing", "share"\]\)/);
  assert.match(reactions, /INSERT INTO video_reactions/);
  assert.match(reactions, /ON CONFLICT\(video_id, reaction\)/);
  assert.match(reactions, /normalizeWhitespace\(value\)/);
  assert.match(reactions, /\/\^\[a-z0-9_-\]\+\$\/i/);
});

test("video APIs validate and format database rows", () => {
  assert.match(videosApi, /SELECT[\s\S]*FROM videos/);
  assert.match(videosApi, /ORDER BY published_at DESC, title ASC/);
  assert.match(videosApi, /parseJson\(row\.karaokeJson, null\)/);
  assert.match(videosApi, /type: "youtube"/);
  assert.match(videoRequests, /INSERT INTO video_requests/);
  assert.match(videoRequests, /status: "pending"/);
  assert.match(videoRequests, /Song title is required/);
  assert.match(videoRequests, /Source URL must be a valid HTTP URL/);
  assert.match(videoRequests, /boundedText\(payload\.title, MAX_TITLE_LENGTH\)/);
  assert.match(validation, /normalizeWhitespace\(value\)/);
  assert.match(validation, /url\.protocol === "http:" \|\| url\.protocol === "https:"/);
});
