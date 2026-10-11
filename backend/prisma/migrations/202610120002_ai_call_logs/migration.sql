-- Per-call AI log (feature, provider, tokens, latency, redacted previews) for the admin AI hub.
CREATE TABLE IF NOT EXISTS "ai_call_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "feature" TEXT NOT NULL,
  "source" TEXT NOT NULL DEFAULT 'WEB',
  "provider_id" TEXT,
  "model" TEXT,
  "status" TEXT NOT NULL,
  "user_id" UUID,
  "input_preview" TEXT,
  "output_preview" TEXT,
  "prompt_tokens" INTEGER NOT NULL DEFAULT 0,
  "completion_tokens" INTEGER NOT NULL DEFAULT 0,
  "tokens_estimated" BOOLEAN NOT NULL DEFAULT false,
  "latency_ms" INTEGER NOT NULL DEFAULT 0,
  "error" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_call_logs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "ai_call_logs_feature_created_at_idx" ON "ai_call_logs"("feature", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "ai_call_logs_created_at_idx" ON "ai_call_logs"("created_at" DESC);
