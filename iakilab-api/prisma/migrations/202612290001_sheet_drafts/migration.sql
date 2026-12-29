CREATE TABLE "SheetDraft" (
 "laboratoryId" UUID NOT NULL REFERENCES "Laboratory"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "id" UUID NOT NULL,
 "revision" INTEGER NOT NULL CHECK ("revision" > 0),
 "matrix" TEXT NOT NULL,
 "author" UUID NOT NULL,
 "editor" UUID NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "savedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "current" BOOLEAN NOT NULL DEFAULT TRUE,
 "publishedId" UUID,
 "content" JSONB NOT NULL,
 PRIMARY KEY ("laboratoryId","id","revision")
);
CREATE INDEX "SheetDraft_laboratoryId_matrix_current_idx" ON "SheetDraft"("laboratoryId","matrix","current");
CREATE UNIQUE INDEX "SheetDraft_active" ON "SheetDraft"("laboratoryId","id") WHERE "current";
