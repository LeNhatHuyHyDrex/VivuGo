-- Recommender implicit-feedback log (additive, idempotent). See ml/SPEC.md section 3.3.
CREATE TABLE IF NOT EXISTS "user_interactions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "entity_type" TEXT NOT NULL,
  "entity_id" UUID NOT NULL,
  "event" TEXT NOT NULL,
  "surface" TEXT,
  "context" JSONB,
  "model_version" TEXT,
  "client_event_id" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_interactions_pkey" PRIMARY KEY ("id")
);

DO $$ BEGIN
  ALTER TABLE "user_interactions" ADD CONSTRAINT "user_interactions_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "user_interactions_user_id_client_event_id_key"
  ON "user_interactions"("user_id", "client_event_id");
CREATE INDEX IF NOT EXISTS "user_interactions_user_id_created_at_idx" ON "user_interactions"("user_id", "created_at");
CREATE INDEX IF NOT EXISTS "user_interactions_entity_type_entity_id_idx" ON "user_interactions"("entity_type", "entity_id");
CREATE INDEX IF NOT EXISTS "user_interactions_event_idx" ON "user_interactions"("event");
