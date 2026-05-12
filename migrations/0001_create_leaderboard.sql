CREATE TABLE IF NOT EXISTS video_reactions (
  video_id TEXT NOT NULL CHECK (length(video_id) BETWEEN 1 AND 100),
  reaction TEXT NOT NULL CHECK (reaction IN ('love', 'sing', 'share')),
  count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (video_id, reaction)
);

CREATE INDEX IF NOT EXISTS idx_video_reactions_video
  ON video_reactions (video_id);
