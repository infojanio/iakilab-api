ALTER TABLE "FieldDevice" ADD COLUMN "profile" JSONB, ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "FieldDevice" ALTER COLUMN "updatedAt" DROP DEFAULT;
CREATE UNIQUE INDEX "FieldDeviceEvent_laboratoryId_id_key" ON "FieldDeviceEvent"("laboratoryId", "id");

CREATE TABLE "FieldDeviceCategory" (
 "laboratoryId" UUID NOT NULL REFERENCES "Laboratory"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "name" TEXT NOT NULL, PRIMARY KEY ("laboratoryId", "name")
);
CREATE TABLE "FieldDeviceParameter" (
 "laboratoryId" UUID NOT NULL, "deviceId" UUID NOT NULL, "parameter" TEXT NOT NULL,
 PRIMARY KEY ("laboratoryId", "deviceId", "parameter"),
 FOREIGN KEY ("laboratoryId", "deviceId") REFERENCES "FieldDevice"("laboratoryId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "FieldDeviceParameter_laboratoryId_parameter_idx" ON "FieldDeviceParameter"("laboratoryId", "parameter");

CREATE TABLE "FieldDeviceAllocation" (
 "laboratoryId" UUID NOT NULL, "deviceId" UUID NOT NULL, "routeId" UUID NOT NULL,
 "deliveredAt" TIMESTAMP(3) NOT NULL, "deliveredBy" TEXT NOT NULL, "receivedBy" TEXT NOT NULL,
 "returnedAt" TIMESTAMP(3), "returnedBy" TEXT, "returnCondition" TEXT,
 PRIMARY KEY ("laboratoryId", "deviceId", "routeId"),
 FOREIGN KEY ("laboratoryId", "deviceId") REFERENCES "FieldDevice"("laboratoryId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
 FOREIGN KEY ("laboratoryId", "routeId") REFERENCES "CollectionRoute"("laboratoryId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "FieldDeviceAllocation_laboratoryId_routeId_idx" ON "FieldDeviceAllocation"("laboratoryId", "routeId");
CREATE UNIQUE INDEX "FieldDeviceAllocation_open_key" ON "FieldDeviceAllocation"("laboratoryId", "deviceId") WHERE "returnedAt" IS NULL;
ALTER TABLE "StockMovement" ADD COLUMN "deviceEventId" UUID,
 ADD FOREIGN KEY ("laboratoryId", "deviceEventId") REFERENCES "FieldDeviceEvent"("laboratoryId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "StockMovement_laboratoryId_deviceEventId_idx" ON "StockMovement"("laboratoryId", "deviceEventId");
ALTER TABLE "Sample" ADD COLUMN "analysisEquipment" JSONB;
