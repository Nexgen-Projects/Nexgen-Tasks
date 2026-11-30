-- Migration: add_note
-- Estrutural e idempotente. Anotações não rendem XP nem moedas.
-- updated_at é atualizado somente pelo Prisma (@updatedAt); não há trigger.

CREATE TABLE IF NOT EXISTS "note" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "title" TEXT NOT NULL,
  "content" TEXT,
  "pinned" BOOLEAN NOT NULL DEFAULT FALSE,
  "color" TEXT NOT NULL DEFAULT 'default',
  "id_usuario" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "note_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "note_id_usuario_fkey"
    FOREIGN KEY ("id_usuario")
    REFERENCES "usuario"("id_usuario")
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT "note_color_check"
    CHECK ("color" IN ('default', 'yellow', 'blue', 'green', 'pink', 'purple'))
);

CREATE INDEX IF NOT EXISTS "note_id_usuario_pinned_updated_at_idx"
ON "note" ("id_usuario", "pinned" DESC, "updated_at" DESC);
