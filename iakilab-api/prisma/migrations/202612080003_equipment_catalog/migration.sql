CREATE TABLE "EquipmentCatalogItem" (
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "usage" TEXT NOT NULL,
    "suggestedParameters" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "active" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "EquipmentCatalogItem_pkey" PRIMARY KEY ("key")
);

ALTER TABLE "FieldDevice" ADD COLUMN "catalogKey" TEXT;
CREATE INDEX "FieldDevice_catalogKey_idx" ON "FieldDevice"("catalogKey");
ALTER TABLE "FieldDevice" ADD CONSTRAINT "FieldDevice_catalogKey_fkey"
    FOREIGN KEY ("catalogKey") REFERENCES "EquipmentCatalogItem"("key") ON DELETE RESTRICT ON UPDATE CASCADE;
