-- AlterTable
ALTER TABLE "tarefa" ADD COLUMN "data_conclusao" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "tarefa_id_usuario_data_conclusao_idx" ON "tarefa"("id_usuario", "data_conclusao");
