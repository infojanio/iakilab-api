CREATE TABLE "ReportPdfTemplate" (
  "laboratoryId" UUID NOT NULL REFERENCES "Laboratory"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "kind" "ReportKind" NOT NULL CHECK ("kind" IN ('WATER', 'SOIL')),
  "fields" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  PRIMARY KEY ("laboratoryId", "userId", "kind")
);
