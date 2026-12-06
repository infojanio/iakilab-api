ALTER TABLE "Laboratory"
    ADD COLUMN "phone" TEXT,
    ADD COLUMN "city" TEXT,
    ADD COLUMN "postalCode" TEXT,
    ADD COLUMN "street" TEXT,
    ADD COLUMN "latitude" DOUBLE PRECISION,
    ADD COLUMN "longitude" DOUBLE PRECISION,
    ADD COLUMN "avatarUrl" TEXT,
    ADD COLUMN "bannerUrl" TEXT;

ALTER TABLE "Plan" ADD COLUMN "durationDays" INTEGER NOT NULL DEFAULT 30;

ALTER TABLE "Plan"
    ALTER COLUMN "maxUsers" DROP NOT NULL,
    ALTER COLUMN "maxReports" DROP NOT NULL,
    ALTER COLUMN "storageBytes" DROP NOT NULL;
