-- AlterTable
ALTER TABLE "Sample" ADD COLUMN     "receptionData" JSONB,
ADD COLUMN     "recollectionOfId" UUID,
ADD COLUMN     "recollectionResolvedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "CollectionRoute" ADD COLUMN     "boxReceipt" JSONB;

-- AlterTable
ALTER TABLE "CollectionStop" ADD COLUMN     "fieldRecord" JSONB,
ADD COLUMN     "interestedParty" TEXT,
ADD COLUMN     "pointCode" TEXT,
ADD COLUMN     "protocol" TEXT,
ADD COLUMN     "recollectionRecord" JSONB,
ADD COLUMN     "referencePoint" TEXT;

-- CreateTable
CREATE TABLE "FieldProfile" (
    "laboratoryId" UUID NOT NULL,
    "collectionType" TEXT NOT NULL,
    "parameters" JSONB NOT NULL,

    CONSTRAINT "FieldProfile_pkey" PRIMARY KEY ("laboratoryId","collectionType")
);

-- CreateTable
CREATE TABLE "FieldCorrection" (
    "id" UUID NOT NULL,
    "laboratoryId" UUID NOT NULL,
    "targetId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "authorId" UUID NOT NULL,
    "authorName" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FieldCorrection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FieldCorrection_laboratoryId_targetId_kind_recordedAt_idx" ON "FieldCorrection"("laboratoryId", "targetId", "kind", "recordedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Sample_laboratoryId_recollectionOfId_key" ON "Sample"("laboratoryId", "recollectionOfId");

-- AddForeignKey
ALTER TABLE "Sample" ADD CONSTRAINT "Sample_laboratoryId_recollectionOfId_fkey" FOREIGN KEY ("laboratoryId", "recollectionOfId") REFERENCES "Sample"("laboratoryId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FieldProfile" ADD CONSTRAINT "FieldProfile_laboratoryId_fkey" FOREIGN KEY ("laboratoryId") REFERENCES "Laboratory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FieldCorrection" ADD CONSTRAINT "FieldCorrection_laboratoryId_fkey" FOREIGN KEY ("laboratoryId") REFERENCES "Laboratory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

