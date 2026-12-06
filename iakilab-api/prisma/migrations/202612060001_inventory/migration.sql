CREATE TYPE "BottlePrepStage" AS ENUM ('LEGACY', 'DRAFT', 'FINALIZED', 'REVERSED');
CREATE TYPE "StockMovementKind" AS ENUM ('ENTRY', 'CONSUMPTION', 'LOSS', 'ADJUSTMENT', 'REVERSAL');
ALTER TABLE "BottlePrepLot" ADD COLUMN "stage" "BottlePrepStage" NOT NULL DEFAULT 'LEGACY',
  ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 1;
CREATE TABLE "StockSettings" (
  "laboratoryId" UUID PRIMARY KEY REFERENCES "Laboratory"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "warningDays" INTEGER NOT NULL DEFAULT 30 CHECK ("warningDays" BETWEEN 1 AND 365)
);
CREATE TABLE "StockItem" (
  "id" UUID PRIMARY KEY, "laboratoryId" UUID NOT NULL REFERENCES "Laboratory"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "name" TEXT NOT NULL, "unit" TEXT NOT NULL, "minimum" DECIMAL(24,6) NOT NULL CHECK ("minimum" >= 0)
);
CREATE UNIQUE INDEX "StockItem_laboratoryId_id_key" ON "StockItem"("laboratoryId", "id");
CREATE UNIQUE INDEX "StockItem_laboratoryId_name_key" ON "StockItem"("laboratoryId", "name");
CREATE TABLE "StockLot" (
  "id" UUID PRIMARY KEY, "laboratoryId" UUID NOT NULL, "itemId" UUID NOT NULL, "code" TEXT NOT NULL,
  "balance" DECIMAL(24,6) NOT NULL CHECK ("balance" >= 0), "receivedOn" DATE NOT NULL, "expiresOn" DATE,
  "unitCost" DECIMAL(24,6) CHECK ("unitCost" >= 0),
  FOREIGN KEY ("laboratoryId", "itemId") REFERENCES "StockItem"("laboratoryId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "StockLot_laboratoryId_id_key" ON "StockLot"("laboratoryId", "id");
CREATE UNIQUE INDEX "StockLot_laboratoryId_itemId_code_key" ON "StockLot"("laboratoryId", "itemId", "code");
CREATE TABLE "StockMovement" (
  "id" UUID PRIMARY KEY, "laboratoryId" UUID NOT NULL, "lotId" UUID NOT NULL, "preparationId" UUID,
  "kind" "StockMovementKind" NOT NULL, "quantity" DECIMAL(24,6) NOT NULL CHECK ("quantity" <> 0),
  "unitCost" DECIMAL(24,6), "occurredOn" DATE NOT NULL, "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actorId" UUID NOT NULL, "actorName" TEXT NOT NULL, "reason" TEXT,
  FOREIGN KEY ("laboratoryId", "lotId") REFERENCES "StockLot"("laboratoryId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY ("laboratoryId", "preparationId") REFERENCES "BottlePrepLot"("laboratoryId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "StockMovement_laboratoryId_occurredOn_recordedAt_idx" ON "StockMovement"("laboratoryId", "occurredOn", "recordedAt");
CREATE INDEX "StockMovement_laboratoryId_preparationId_idx" ON "StockMovement"("laboratoryId", "preparationId");
