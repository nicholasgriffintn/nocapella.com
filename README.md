# nocapella.com

NoCapella is a vertical karaoke feed for short videos. The frontend loads published songs from D1 through `/api/videos`, renders one full-screen video per snap point, and paints timed karaoke lyrics from word-level transcript data.

## Local development

```bash
pnpm install
pnpm dev
```

## Add a video

Set your ElevenLabs key, then run the ingestion script with a YouTube URL, TikTok URL, or local video file.

For YouTube Shorts, install `yt-dlp` first, then pass the URL:

```bash
ELEVENLABS_API_KEY=... pnpm video:add \
  https://www.youtube.com/shorts/gqhO7zL2E78 \
  --title "Kitchen Mic Drop" \
  --artist "Nick" \
  --tags "karaoke,duet,chaos" \
  --animation bounce
```

For TikTok, use the canonical video URL or a `vm.tiktok.com`/`vt.tiktok.com` share URL:

```bash
ELEVENLABS_API_KEY=... pnpm video:add \
  https://www.tiktok.com/@creator/video/7352143699876543210 \
  --title "Bedroom Chorus" \
  --artist "Creator" \
  --tags "karaoke,tiktok,duet" \
  --animation pulse
```

For local files:

```bash
ELEVENLABS_API_KEY=... pnpm video:add ./clip.mp4 \
  --title "Kitchen Mic Drop" \
  --artist "Nick" \
  --tags "karaoke,duet,chaos" \
  --animation bounce
```

The script:

- downloads YouTube and TikTok URLs to a temp file with `yt-dlp` for transcription
- uploads the video file to ElevenLabs Speech to Text using `scribe_v2` by default
- stores YouTube URLs as YouTube embed sources in a generated D1 migration
- stores TikTok URLs as copied local video files so lyric sync, autoplay, and replay remain reliable
- copies local files into `public/videos/`
- records the original platform in `origin`
- converts word timestamps into karaoke cue lines
- creates a numbered migration that upserts the matching `id` into `videos`

Useful options:

- `--id kitchen-mic-drop`
- `--model scribe_v1`
- `--language-code en`
- `--migrations-dir migrations`
- `--primary "#ff2f7d" --secondary "#ffe600" --accent "#34f5c5"`
- `--animation bounce|pulse|strobe|slide`

## Video storage contract

Each row in `videos` stores source fields, origin metadata, and JSON text for tags, theme, and timed karaoke cues. The `/api/videos` response exposes the same video shape used by the feed:

```json
{
  "id": "clip-id",
  "title": "Clip title",
  "artist": "Creator",
  "source": {
    "type": "file",
    "src": "/videos/clip-id.mp4",
    "mimeType": "video/mp4"
  },
  "origin": {
    "platform": "tiktok",
    "sourceId": "7352143699876543210",
    "url": "https://www.tiktok.com/@creator/video/7352143699876543210"
  },
  "loopDuration": 24.2,
  "tags": ["karaoke"],
  "theme": {
    "primary": "#ff2f7d",
    "secondary": "#ffe600",
    "accent": "#34f5c5",
    "backdrop": "#07070a",
    "animation": "bounce"
  },
  "karaoke": {
    "cues": []
  }
}
```

Apply D1 migrations locally or remotely before running the feed against a new database:

```bash
pnpm db:migrate:local
pnpm db:migrate:remote
```

Visitors can submit song suggestions through the request form. Requests are stored in `video_requests` with a `pending` status through `/api/video-requests`.

## Social features

The feed has lightweight reactions for each video:

- **Cheer** adds a crowd signal for strong takes.
- **Sing** marks clips people want to join.
- **Share** opens the native share sheet or copies the clip URL.

Counts are stored in D1 through `/api/reactions`. Apply migrations before relying on reaction counts locally or in production.

## Deploy

Deploys automatically via GitHub Actions on push to `main`. Or deploy manually:

```bash
pnpm deploy
```

## Tech stack

- Cloudflare Workers static asset serving
- Vanilla HTML/CSS/JS modules
- ElevenLabs Speech to Text ingestion script
- Wrangler v4
