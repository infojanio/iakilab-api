CREATE SEQUENCE "CollectionBottle_labelNumber_seq";
ALTER TABLE "CollectionBottle"
  ADD COLUMN "labelNumber" INTEGER NOT NULL DEFAULT nextval('"CollectionBottle_labelNumber_seq"'),
  ADD COLUMN "purpose" TEXT,
  ADD COLUMN "preservation" TEXT;
ALTER SEQUENCE "CollectionBottle_labelNumber_seq" OWNED BY "CollectionBottle"."labelNumber";
CREATE UNIQUE INDEX "CollectionBottle_labelNumber_key" ON "CollectionBottle"("labelNumber");
