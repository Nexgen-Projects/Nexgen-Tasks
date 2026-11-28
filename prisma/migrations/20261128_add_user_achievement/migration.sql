-- CreateTable
CREATE TABLE "user_achievement" (
    "id" UUID NOT NULL,
    "id_usuario" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "unlocked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_achievement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_achievement_id_usuario_code_key" ON "user_achievement"("id_usuario", "code");

-- CreateIndex
CREATE INDEX "user_achievement_id_usuario_unlocked_at_idx" ON "user_achievement"("id_usuario", "unlocked_at");

-- AddForeignKey
ALTER TABLE "user_achievement"
ADD CONSTRAINT "user_achievement_id_usuario_fkey" FOREIGN KEY ("id_usuario") REFERENCES "usuario"("id_usuario") ON DELETE CASCADE ON UPDATE CASCADE;
