ALTER TABLE "ServiceOrder" ADD COLUMN "operationalClosedAt" TIMESTAMP(3),
  ADD COLUMN "collectionPlanConfirmedAt" TIMESTAMP(3),
  ADD COLUMN "collectionDocumentsPrintedAt" TIMESTAMP(3);
