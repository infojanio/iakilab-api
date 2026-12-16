CREATE TABLE "BenchPackage" (
    "id" UUID PRIMARY KEY,
    "laboratoryId" UUID NOT NULL REFERENCES "Laboratory"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "familyId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "definition" JSONB NOT NULL,
    "approvedBy" UUID NOT NULL,
    "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE ("laboratoryId", "id"),
    UNIQUE ("laboratoryId", "familyId", "version")
);

ALTER TABLE "BenchAssay" ADD COLUMN "packageId" UUID,
  ADD CONSTRAINT "BenchAssay_laboratoryId_packageId_fkey" FOREIGN KEY ("laboratoryId", "packageId")
    REFERENCES "BenchPackage" ("laboratoryId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
