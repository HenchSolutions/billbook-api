CREATE TABLE IF NOT EXISTS "user_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "refresh_token_hash" varchar(64) NOT NULL,
  "expires_at" timestamp NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_user_sessions_user_id" ON "user_sessions" ("user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "uq_user_sessions_refresh_token_hash" ON "user_sessions" ("refresh_token_hash");

-- Keep everyone who is signed in now signed in.
INSERT INTO "user_sessions" ("user_id", "refresh_token_hash", "expires_at")
SELECT "id", "refresh_token_hash", now() + interval '7 days'
FROM "users"
WHERE "refresh_token_hash" IS NOT NULL;
