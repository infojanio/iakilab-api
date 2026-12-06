CREATE TYPE "SampleAnalysisKind" AS ENUM ('SOIL', 'PIGMENTS');

ALTER TABLE "SoilAnalysis"
  ADD COLUMN "kind" "SampleAnalysisKind" NOT NULL DEFAULT 'SOIL',
  DROP CONSTRAINT "SoilAnalysis_pkey",
  ADD CONSTRAINT "SoilAnalysis_pkey" PRIMARY KEY ("laboratoryId", "sampleId", "kind", "version");
