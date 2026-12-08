-- AlterTable
ALTER TABLE "Course" ADD COLUMN     "contentPath" TEXT,
ADD COLUMN     "contentUpdatedAt" TIMESTAMP(3),
ADD COLUMN     "stats" JSONB;

-- AlterTable
ALTER TABLE "Lecture" ADD COLUMN     "sourceKey" TEXT,
ADD COLUMN     "topic" TEXT;

-- AlterTable
ALTER TABLE "Section" ADD COLUMN     "sourceKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Lecture_sourceKey_key" ON "Lecture"("sourceKey");

-- CreateIndex
CREATE UNIQUE INDEX "Section_sourceKey_key" ON "Section"("sourceKey");

