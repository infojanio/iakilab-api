-- AlterTable
ALTER TABLE "Sample" ADD COLUMN     "externalIdentification" TEXT,
ALTER COLUMN "collectedAt" DROP NOT NULL;

-- AlterTable
ALTER TABLE "CollectionRoute" ADD COLUMN     "collectorId" UUID,
ADD COLUMN     "completedAt" TIMESTAMP(3),
ADD COLUMN     "name" TEXT,
ADD COLUMN     "occurrenceDate" DATE,
ADD COLUMN     "planId" UUID;

-- AlterTable
ALTER TABLE "CollectionStop" ADD COLUMN     "collectedAt" TIMESTAMP(3),
ADD COLUMN     "collectionType" TEXT,
ADD COLUMN     "locality" TEXT,
ADD COLUMN     "observations" TEXT,
ALTER COLUMN "sampleId" DROP NOT NULL,
ALTER COLUMN "serviceOrderId" DROP NOT NULL,
ALTER COLUMN "orderNumber" DROP NOT NULL;

-- CreateTable
CREATE TABLE "CollectionPlan" (
    "id" UUID NOT NULL,
    "laboratoryId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "collectorId" UUID NOT NULL,
    "recurrence" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "points" JSONB NOT NULL,

    CONSTRAINT "CollectionPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CollectionBottle" (
    "laboratoryId" UUID NOT NULL,
    "stopId" UUID NOT NULL,
    "sampleId" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "collected" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "CollectionBottle_pkey" PRIMARY KEY ("laboratoryId","stopId","sampleId","number")
);

-- CreateIndex
CREATE UNIQUE INDEX "CollectionPlan_laboratoryId_id_key" ON "CollectionPlan"("laboratoryId", "id");

-- CreateIndex
CREATE INDEX "CollectionBottle_laboratoryId_sampleId_idx" ON "CollectionBottle"("laboratoryId", "sampleId");

-- CreateIndex
CREATE UNIQUE INDEX "CollectionRoute_laboratoryId_planId_occurrenceDate_key" ON "CollectionRoute"("laboratoryId", "planId", "occurrenceDate");

-- AddForeignKey
ALTER TABLE "CollectionRoute" ADD CONSTRAINT "CollectionRoute_laboratoryId_planId_fkey" FOREIGN KEY ("laboratoryId", "planId") REFERENCES "CollectionPlan"("laboratoryId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollectionPlan" ADD CONSTRAINT "CollectionPlan_laboratoryId_fkey" FOREIGN KEY ("laboratoryId") REFERENCES "Laboratory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollectionBottle" ADD CONSTRAINT "CollectionBottle_laboratoryId_stopId_fkey" FOREIGN KEY ("laboratoryId", "stopId") REFERENCES "CollectionStop"("laboratoryId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollectionBottle" ADD CONSTRAINT "CollectionBottle_laboratoryId_sampleId_fkey" FOREIGN KEY ("laboratoryId", "sampleId") REFERENCES "Sample"("laboratoryId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

