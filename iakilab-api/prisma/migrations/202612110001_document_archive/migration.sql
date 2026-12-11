CREATE TYPE "DocumentArchiveKind" AS ENUM ('REPORT', 'SERVICE_ORDER');
CREATE TYPE "DocumentArchiveStatus" AS ENUM ('PENDING', 'ARCHIVED', 'FAILED');

CREATE TABLE "DocumentArchive" (
    "id" UUID NOT NULL,
    "laboratoryId" UUID NOT NULL,
    "kind" "DocumentArchiveKind" NOT NULL,
    "documentId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "objectKey" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "byteLength" INTEGER NOT NULL,
    "status" "DocumentArchiveStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "leaseToken" UUID,
    "leaseUntil" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),
    "failureCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DocumentArchive_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DocumentArchive_laboratoryId_fkey" FOREIGN KEY ("laboratoryId") REFERENCES "Laboratory"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "DocumentArchive_storageKey_key" ON "DocumentArchive"("storageKey");
CREATE UNIQUE INDEX "DocumentArchive_objectKey_key" ON "DocumentArchive"("objectKey");
CREATE UNIQUE INDEX "DocumentArchive_laboratoryId_kind_documentId_version_key" ON "DocumentArchive"("laboratoryId","kind","documentId","version");
CREATE INDEX "DocumentArchive_nextAttemptAt_leaseUntil_idx" ON "DocumentArchive"("nextAttemptAt","leaseUntil");

CREATE TABLE "OfficialOrderPdf" (
    "laboratoryId" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "byteLength" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" UUID NOT NULL,
    CONSTRAINT "OfficialOrderPdf_pkey" PRIMARY KEY ("laboratoryId","orderId","version"),
    CONSTRAINT "OfficialOrderPdf_laboratoryId_orderId_fkey" FOREIGN KEY ("laboratoryId","orderId") REFERENCES "ServiceOrder"("laboratoryId","id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "OfficialOrderPdf_storageKey_key" ON "OfficialOrderPdf"("storageKey");
