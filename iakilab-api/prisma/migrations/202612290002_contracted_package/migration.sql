ALTER TABLE "ServiceOrder" ADD COLUMN "contractedPackageId" UUID;
ALTER TABLE "ServiceOrder" ADD CONSTRAINT "ServiceOrder_laboratoryId_contractedPackageId_fkey"
 FOREIGN KEY ("laboratoryId","contractedPackageId") REFERENCES "BenchPackage"("laboratoryId","id")
 ON DELETE RESTRICT ON UPDATE CASCADE;
