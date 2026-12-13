CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE OR REPLACE FUNCTION sb_unaccent(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$;

CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY, name text NOT NULL, handle text NOT NULL UNIQUE,
  bio text NOT NULL DEFAULT '', avatar text NOT NULL DEFAULT '', cover text NOT NULL DEFAULT '',
  method text NOT NULL, ident text NOT NULL, pass text NOT NULL, settings jsonb NOT NULL,
  UNIQUE (method, ident));
CREATE TABLE IF NOT EXISTS sessions (
  token text PRIMARY KEY, user_id text NOT NULL REFERENCES users ON DELETE CASCADE, expires_at double precision NOT NULL);
CREATE TABLE IF NOT EXISTS otps (
  flow text PRIMARY KEY, kind text NOT NULL, code text NOT NULL, data jsonb NOT NULL,
  attempts int NOT NULL DEFAULT 0, expires_at double precision NOT NULL);
CREATE TABLE IF NOT EXISTS follows (
  follower text REFERENCES users ON DELETE CASCADE, followee text REFERENCES users ON DELETE CASCADE,
  PRIMARY KEY (follower, followee));
CREATE TABLE IF NOT EXISTS blocks (
  blocker text REFERENCES users ON DELETE CASCADE, blocked text REFERENCES users ON DELETE CASCADE,
  PRIMARY KEY (blocker, blocked));
CREATE TABLE IF NOT EXISTS posts (
  id text PRIMARY KEY, author_id text NOT NULL REFERENCES users ON DELETE CASCADE, photos jsonb NOT NULL,
  score double precision NOT NULL, caption text NOT NULL DEFAULT '', place text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '', area text NOT NULL DEFAULT '', lat double precision, lng double precision,
  loc_vis int NOT NULL DEFAULT 0, sponsored boolean NOT NULL DEFAULT false, created_at double precision NOT NULL);
CREATE INDEX IF NOT EXISTS posts_new ON posts (created_at DESC);
CREATE INDEX IF NOT EXISTS posts_author ON posts (author_id, created_at DESC);
CREATE TABLE IF NOT EXISTS likes (
  post_id text REFERENCES posts ON DELETE CASCADE, user_id text REFERENCES users ON DELETE CASCADE,
  PRIMARY KEY (post_id, user_id));
CREATE TABLE IF NOT EXISTS saves (
  user_id text REFERENCES users ON DELETE CASCADE, post_id text REFERENCES posts ON DELETE CASCADE,
  want boolean NOT NULL DEFAULT true, PRIMARY KEY (user_id, post_id));
CREATE TABLE IF NOT EXISTS hidden (
  user_id text REFERENCES users ON DELETE CASCADE, post_id text REFERENCES posts ON DELETE CASCADE,
  PRIMARY KEY (user_id, post_id));
CREATE TABLE IF NOT EXISTS saved_places (
  user_id text REFERENCES users ON DELETE CASCADE, name text NOT NULL, lat double precision, lng double precision,
  at double precision NOT NULL, PRIMARY KEY (user_id, name));
CREATE TABLE IF NOT EXISTS comments (
  id text PRIMARY KEY, post_id text NOT NULL REFERENCES posts ON DELETE CASCADE,
  author_id text NOT NULL REFERENCES users ON DELETE CASCADE,
  parent_id text REFERENCES comments ON DELETE CASCADE, reply_to text NOT NULL DEFAULT '',
  text text NOT NULL, edited boolean NOT NULL DEFAULT false, at double precision NOT NULL);
CREATE INDEX IF NOT EXISTS comments_post ON comments (post_id, at);
CREATE TABLE IF NOT EXISTS comment_likes (
  comment_id text REFERENCES comments ON DELETE CASCADE, user_id text REFERENCES users ON DELETE CASCADE,
  PRIMARY KEY (comment_id, user_id));
CREATE TABLE IF NOT EXISTS messages (
  id text PRIMARY KEY, from_id text NOT NULL REFERENCES users ON DELETE CASCADE,
  to_id text NOT NULL REFERENCES users ON DELETE CASCADE, text text NOT NULL DEFAULT '',
  post_id text REFERENCES posts ON DELETE SET NULL, at double precision NOT NULL, read boolean NOT NULL DEFAULT false);
CREATE TABLE IF NOT EXISTS notifications (
  id text PRIMARY KEY, to_id text NOT NULL REFERENCES users ON DELETE CASCADE,
  from_id text NOT NULL REFERENCES users ON DELETE CASCADE, type text NOT NULL,
  post_id text REFERENCES posts ON DELETE CASCADE, text text, at double precision NOT NULL,
  read boolean NOT NULL DEFAULT false);
CREATE INDEX IF NOT EXISTS notifications_to ON notifications (to_id, at DESC);
CREATE TABLE IF NOT EXISTS reports (
  id text PRIMARY KEY, by_id text REFERENCES users ON DELETE SET NULL, type text NOT NULL,
  target_id text NOT NULL, reason text NOT NULL, at double precision NOT NULL);
CREATE TABLE IF NOT EXISTS app_config (key text PRIMARY KEY, value jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS push_subs (
  endpoint text PRIMARY KEY, session text NOT NULL REFERENCES sessions ON DELETE CASCADE,
  lang text NOT NULL DEFAULT 'vi', pending jsonb);
