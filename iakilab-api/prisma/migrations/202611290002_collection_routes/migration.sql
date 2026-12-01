-- CreateEnum
CREATE TYPE "CollectionOutcome" AS ENUM ('COLLECTED', 'PARTIAL', 'NOT_COLLECTED');

-- CreateTable
CREATE TABLE "CollectionRoute" (
    "id" UUID NOT NULL,
    "laboratoryId" UUID NOT NULL,
    "plannedDate" DATE NOT NULL,
    "collector" TEXT NOT NULL,
    "dispatchedAt" TIMESTAMP(3),
    "dispatchedBy" TEXT,
    "dispatchItems" JSONB,

    CONSTRAINT "CollectionRoute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CollectionStop" (
    "id" UUID NOT NULL,
    "laboratoryId" UUID NOT NULL,
    "routeId" UUID NOT NULL,
    "sampleId" UUID NOT NULL,
    "serviceOrderId" UUID NOT NULL,+
    "previousStopId" UUID,
    "position" INTEGER NOT NULL,
    "location" TEXT NOT NULL,
    "sampleCode" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "sheet" TEXT NOT NULL,
    "bottles" INTEGER NOT NULL,
    "outcome" "CollectionOutcome",
    "reason" TEXT,
    "executedAt" TIMESTAMP(3),
    "executedBy" TEXT,

    CONSTRAINT "CollectionStop_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CollectionRoute_laboratoryId_plannedDate_idx" ON "CollectionRoute"("laboratoryId", "plannedDate");

-- CreateIndex
CREATE UNIQUE INDEX "CollectionRoute_laboratoryId_id_key" ON "CollectionRoute"("laboratoryId", "id");

-- CreateIndex
CREATE INDEX "CollectionStop_laboratoryId_routeId_idx" ON "CollectionStop"("laboratoryId", "routeId");

-- CreateIndex
CREATE INDEX "CollectionStop_laboratoryId_sampleId_idx" ON "CollectionStop"("laboratoryId", "sampleId");

-- CreateIndex
CREATE UNIQUE INDEX "CollectionStop_laboratoryId_id_key" ON "CollectionStop"("laboratoryId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "CollectionStop_laboratoryId_previousStopId_key" ON "CollectionStop"("laboratoryId", "previousStopId");

-- AddForeignKey
ALTER TABLE "CollectionRoute" ADD CONSTRAINT "CollectionRoute_laboratoryId_fkey" FOREIGN KEY ("laboratoryId") REFERENCES "Laboratory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollectionStop" ADD CONSTRAINT "CollectionStop_laboratoryId_routeId_fkey" FOREIGN KEY ("laboratoryId", "routeId") REFERENCES "CollectionRoute"("laboratoryId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollectionStop" ADD CONSTRAINT "CollectionStop_laboratoryId_sampleId_fkey" FOREIGN KEY ("laboratoryId", "sampleId") REFERENCES "Sample"("laboratoryId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollectionStop" ADD CONSTRAINT "CollectionStop_laboratoryId_serviceOrderId_fkey" FOREIGN KEY ("laboratoryId", "serviceOrderId") REFERENCES "ServiceOrder"("laboratoryId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollectionStop" ADD CONSTRAINT "CollectionStop_laboratoryId_previousStopId_fkey" FOREIGN KEY ("laboratoryId", "previousStopId") REFERENCES "CollectionStop"("laboratoryId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Preserve one initial plan per sample and one successor per recorded visit.
CREATE UNIQUE INDEX "CollectionStop_initial_sample_key"
ON "CollectionStop" ("laboratoryId", "sampleId") WHERE "previousStopId" IS NULL;

ALTER TABLE "CollectionStop" ADD CONSTRAINT "CollectionStop_execution_check" CHECK (
  ("outcome" IS NULL AND "reason" IS NULL AND "executedAt" IS NULL AND "executedBy" IS NULL)
  OR ("outcome" IS NOT NULL AND "executedAt" IS NOT NULL AND "executedBy" IS NOT NULL
    AND ("outcome" = 'COLLECTED' OR COALESCE(length(btrim("reason")), 0) > 0))
);
