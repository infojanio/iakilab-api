CREATE TABLE "StockCatalogItem" (
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "suggestedUnit" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "StockCatalogItem_pkey" PRIMARY KEY ("key")
);

ALTER TABLE "StockItem" ADD COLUMN "catalogKey" TEXT;
ALTER TABLE "StockLot" ADD COLUMN "supplier" TEXT;
CREATE UNIQUE INDEX "StockItem_laboratoryId_catalogKey_key" ON "StockItem"("laboratoryId", "catalogKey");
ALTER TABLE "StockItem" ADD CONSTRAINT "StockItem_catalogKey_fkey"
    FOREIGN KEY ("catalogKey") REFERENCES "StockCatalogItem"("key") ON DELETE RESTRICT ON UPDATE CASCADE;
