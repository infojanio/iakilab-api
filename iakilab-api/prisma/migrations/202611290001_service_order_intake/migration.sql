CREATE TYPE "SampleOrigin" AS ENUM ('OWN_COLLECTION', 'EXTERNAL_DELIVERY');

ALTER TABLE "ServiceOrder"
    ADD COLUMN "clientId" UUID,
    ADD COLUMN "internalUnit" TEXT,
    ADD COLUMN "requestedService" TEXT,
    ADD COLUMN "sampleOrigin" "SampleOrigin",
    ADD COLUMN "deliveryDueDate" DATE,
    ADD CONSTRAINT "ServiceOrder_laboratoryId_clientId_fkey"
      FOREIGN KEY ("laboratoryId", "clientId") REFERENCES "Client"("laboratoryId", "id")
      ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "ServiceOrder_laboratoryId_clientId_idx" ON "ServiceOrder"("laboratoryId", "clientId");

ALTER TABLE "Sample"
    ADD COLUMN "collectionPoint" TEXT,
    ADD COLUMN "property" TEXT,
    ADD COLUMN "plot" TEXT,
    ADD COLUMN "depth" TEXT;
