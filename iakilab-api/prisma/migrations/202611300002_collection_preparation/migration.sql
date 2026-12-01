-- AlterTable
ALTER TABLE "CollectionRoute" ADD COLUMN     "dispatchEvidence" JSONB,
ADD COLUMN     "preparation" JSONB;

-- CreateTable
CREATE TABLE "FieldDevice" (
    "id" UUID NOT NULL,
    "laboratoryId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "serial" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "FieldDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FieldDeviceEvent" (
    "id" UUID NOT NULL,
    "laboratoryId" UUID NOT NULL,
    "deviceId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "record" JSONB NOT NULL,
    "evidence" JSONB,
    "supersedesId" UUID,

    CONSTRAINT "FieldDeviceEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BottlePrepLot" (
    "id" UUID NOT NULL,
    "laboratoryId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "bottleType" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "used" INTEGER NOT NULL DEFAULT 0,
    "preparedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "available" BOOLEAN NOT NULL DEFAULT true,
    "record" JSONB NOT NULL,

    CONSTRAINT "BottlePrepLot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DispatchRule" (
    "id" UUID NOT NULL,
    "laboratoryId" UUID NOT NULL,
    "condition" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "deviceType" TEXT,
    "collectionType" TEXT,
    "intervalHours" INTEGER,

    CONSTRAINT "DispatchRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FieldDevice_laboratoryId_id_key" ON "FieldDevice"("laboratoryId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "FieldDevice_laboratoryId_code_key" ON "FieldDevice"("laboratoryId", "code");

-- CreateIndex
CREATE INDEX "FieldDeviceEvent_laboratoryId_deviceId_occurredAt_idx" ON "FieldDeviceEvent"("laboratoryId", "deviceId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "FieldDeviceEvent_laboratoryId_supersedesId_key" ON "FieldDeviceEvent"("laboratoryId", "supersedesId");

-- CreateIndex
CREATE UNIQUE INDEX "BottlePrepLot_laboratoryId_id_key" ON "BottlePrepLot"("laboratoryId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "BottlePrepLot_laboratoryId_code_key" ON "BottlePrepLot"("laboratoryId", "code");

-- CreateIndex
CREATE INDEX "DispatchRule_laboratoryId_idx" ON "DispatchRule"("laboratoryId");

-- AddForeignKey
ALTER TABLE "FieldDevice" ADD CONSTRAINT "FieldDevice_laboratoryId_fkey" FOREIGN KEY ("laboratoryId") REFERENCES "Laboratory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FieldDeviceEvent" ADD CONSTRAINT "FieldDeviceEvent_laboratoryId_deviceId_fkey" FOREIGN KEY ("laboratoryId", "deviceId") REFERENCES "FieldDevice"("laboratoryId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BottlePrepLot" ADD CONSTRAINT "BottlePrepLot_laboratoryId_fkey" FOREIGN KEY ("laboratoryId") REFERENCES "Laboratory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DispatchRule" ADD CONSTRAINT "DispatchRule_laboratoryId_fkey" FOREIGN KEY ("laboratoryId") REFERENCES "Laboratory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

