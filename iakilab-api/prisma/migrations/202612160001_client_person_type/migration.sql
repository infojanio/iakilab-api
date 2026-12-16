CREATE TYPE "ClientPersonType" AS ENUM ('PF', 'PJ');
ALTER TABLE "Client" ADD COLUMN "personType" "ClientPersonType", ADD COLUMN "tradeName" TEXT;
CREATE INDEX "Client_active_document_normalized" ON "Client"
("laboratoryId", upper(regexp_replace("document", '[[:space:]./-]', '', 'g'))) WHERE active;
