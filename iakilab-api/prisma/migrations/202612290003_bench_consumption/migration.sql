ALTER TABLE "StockMovement" ADD COLUMN "assayId" UUID, ADD COLUMN "assayRevision" INTEGER,
 ADD CONSTRAINT "StockMovement_laboratoryId_assayId_fkey" FOREIGN KEY ("laboratoryId","assayId")
 REFERENCES "BenchAssay"("laboratoryId","id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "StockMovement_laboratoryId_assayId_lotId_key" ON "StockMovement"("laboratoryId","assayId","lotId");
