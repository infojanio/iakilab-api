CREATE TYPE "SoilAnalysisStage" AS ENUM ('DRAFT', 'IN_REVIEW', 'RETURNED', 'APPROVED');

CREATE TABLE "SoilAnalysis" (
    "laboratoryId" UUID NOT NULL,
    "sampleId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "stage" "SoilAnalysisStage" NOT NULL DEFAULT 'DRAFT',
    "calculation" JSONB NOT NULL,
    "updatedBy" UUID NOT NULL,
    "submittedBy" UUID,
    "submittedAt" TIMESTAMP(3),
    "reviewedBy" UUID,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    CONSTRAINT "SoilAnalysis_pkey" PRIMARY KEY ("laboratoryId", "sampleId", "version"),
    CONSTRAINT "SoilAnalysis_laboratoryId_sampleId_fkey"
      FOREIGN KEY ("laboratoryId", "sampleId") REFERENCES "Sample"("laboratoryId", "id")
      ON DELETE RESTRICT ON UPDATE CASCADE
);
