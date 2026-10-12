-- Moderated news/community feed (additive; legacy rows stay EDITORIAL + PUBLISHED).
DO $$ BEGIN
  CREATE TYPE "NewsAuthorType" AS ENUM ('EDITORIAL', 'USER', 'PARTNER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "news_articles" ADD COLUMN IF NOT EXISTS "author_type" "NewsAuthorType" NOT NULL DEFAULT 'EDITORIAL';
ALTER TABLE "news_articles" ADD COLUMN IF NOT EXISTS "author_id" UUID;
ALTER TABLE "news_articles" ADD COLUMN IF NOT EXISTS "accommodation_id" UUID;
ALTER TABLE "news_articles" ADD COLUMN IF NOT EXISTS "restaurant_id" UUID;
ALTER TABLE "news_articles" ADD COLUMN IF NOT EXISTS "destination" TEXT;
ALTER TABLE "news_articles" ADD COLUMN IF NOT EXISTS "like_count" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "news_articles" ADD COLUMN IF NOT EXISTS "moderation_note" TEXT;
ALTER TABLE "news_articles" ADD COLUMN IF NOT EXISTS "submitted_at" TIMESTAMPTZ(6);
ALTER TABLE "news_articles" ADD COLUMN IF NOT EXISTS "attached_trip_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE INDEX IF NOT EXISTS "news_articles_status_author_type_published_at_idx" ON "news_articles"("status", "author_type", "published_at");
CREATE INDEX IF NOT EXISTS "news_articles_author_id_idx" ON "news_articles"("author_id");
ALTER TABLE "news_articles" DROP CONSTRAINT IF EXISTS "news_articles_author_id_fkey";
ALTER TABLE "news_articles" ADD CONSTRAINT "news_articles_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "news_likes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "article_id" INTEGER NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "news_likes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "news_likes_user_id_article_id_key" ON "news_likes"("user_id", "article_id");
CREATE INDEX IF NOT EXISTS "news_likes_article_id_idx" ON "news_likes"("article_id");
ALTER TABLE "news_likes" DROP CONSTRAINT IF EXISTS "news_likes_user_id_fkey";
ALTER TABLE "news_likes" ADD CONSTRAINT "news_likes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "news_likes" DROP CONSTRAINT IF EXISTS "news_likes_article_id_fkey";
ALTER TABLE "news_likes" ADD CONSTRAINT "news_likes_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "news_articles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "permissions" ("id", "key", "scope") VALUES
  (gen_random_uuid(), 'news.create.own', 'OWN'),
  (gen_random_uuid(), 'news.like.own', 'OWN'),
  (gen_random_uuid(), 'news.create.own_property', 'PROPERTY'),
  (gen_random_uuid(), 'news.manage.global', 'GLOBAL')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("id", "role", "permission_id")
SELECT gen_random_uuid(), r.role::"UserRoleEnum", p.id
FROM "permissions" p
JOIN (VALUES
  ('USER', 'news.create.own'), ('PARTNER', 'news.create.own'), ('ADMIN', 'news.create.own'), ('OWNER', 'news.create.own'),
  ('USER', 'news.like.own'), ('PARTNER', 'news.like.own'), ('ADMIN', 'news.like.own'), ('OWNER', 'news.like.own'),
  ('PARTNER', 'news.create.own_property'), ('OWNER', 'news.create.own_property'),
  ('ADMIN', 'news.manage.global'), ('OWNER', 'news.manage.global')
) AS r(role, key) ON r.key = p.key
ON CONFLICT ("role", "permission_id") DO NOTHING;
