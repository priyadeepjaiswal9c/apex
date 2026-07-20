-- Add a terminal failure state so tailoring errors never leave work in progress forever.
ALTER TYPE "AppStatus" ADD VALUE 'FAILED' AFTER 'TAILORING';

-- The app has one canonical profile. The unique key makes first-request seeding atomic.
ALTER TABLE "Profile"
ADD COLUMN "singletonKey" TEXT NOT NULL DEFAULT 'canonical';

CREATE UNIQUE INDEX "Profile_singletonKey_key" ON "Profile"("singletonKey");

-- One opportunity can have at most one tracked application.
CREATE UNIQUE INDEX "Application_opportunityId_key" ON "Application"("opportunityId");
