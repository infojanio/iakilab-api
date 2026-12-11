-- CreateEnum
CREATE TYPE "BenchMethodStage" AS ENUM ('DRAFT', 'REVIEW', 'APPROVED', 'ARCHIVED');

-- CreateTable
CREATE TABLE "BenchMethod" (
    "id" UUID NOT NULL,
    "laboratoryId" UUID NOT NULL,
    "familyId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "stage" "BenchMethodStage" NOT NULL DEFAULT 'DRAFT',
    "definition" JSONB NOT NULL,
    "evidence" JSONB,
    "reason" TEXT NOT NULL,
    "authorId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedBy" UUID,
    "approvedAt" TIMESTAMP(3),
    "archivedBy" UUID,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "BenchMethod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BenchAssay" (
    "id" UUID NOT NULL,
    "laboratoryId" UUID NOT NULL,
    "sampleId" UUID NOT NULL,
    "methodId" UUID NOT NULL,
    "familyId" UUID NOT NULL,
    "assignedBy" UUID NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revision" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "BenchAssay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BenchRecord" (
    "laboratoryId" UUID NOT NULL,
    "assayId" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "stage" "SoilAnalysisStage" NOT NULL,
    "snapshot" JSONB NOT NULL,
    "actorId" UUID NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "BenchRecord_pkey" PRIMARY KEY ("laboratoryId","assayId","revision")
);

-- CreateIndex
CREATE UNIQUE INDEX "BenchMethod_laboratoryId_id_key" ON "BenchMethod"("laboratoryId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "BenchMethod_laboratoryId_familyId_version_key" ON "BenchMethod"("laboratoryId", "familyId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "BenchAssay_laboratoryId_id_key" ON "BenchAssay"("laboratoryId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "BenchAssay_laboratoryId_sampleId_familyId_key" ON "BenchAssay"("laboratoryId", "sampleId", "familyId");

-- AddForeignKey
ALTER TABLE "BenchMethod" ADD CONSTRAINT "BenchMethod_laboratoryId_fkey" FOREIGN KEY ("laboratoryId") REFERENCES "Laboratory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BenchAssay" ADD CONSTRAINT "BenchAssay_laboratoryId_sampleId_fkey" FOREIGN KEY ("laboratoryId", "sampleId") REFERENCES "Sample"("laboratoryId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BenchAssay" ADD CONSTRAINT "BenchAssay_laboratoryId_methodId_fkey" FOREIGN KEY ("laboratoryId", "methodId") REFERENCES "BenchMethod"("laboratoryId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BenchRecord" ADD CONSTRAINT "BenchRecord_laboratoryId_assayId_fkey" FOREIGN KEY ("laboratoryId", "assayId") REFERENCES "BenchAssay"("laboratoryId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
