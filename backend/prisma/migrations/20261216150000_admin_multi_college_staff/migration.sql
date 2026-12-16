-- CreateTable
CREATE TABLE "AdminUserCollege" (
    "adminUserId" TEXT NOT NULL,
    "collegeId" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminUserCollege_pkey" PRIMARY KEY ("adminUserId","collegeId")
);

-- CreateIndex
CREATE INDEX "AdminUserCollege_collegeId_idx" ON "AdminUserCollege"("collegeId");

-- AddForeignKey
ALTER TABLE "AdminUserCollege" ADD CONSTRAINT "AdminUserCollege_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "AdminUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminUserCollege" ADD CONSTRAINT "AdminUserCollege_collegeId_fkey" FOREIGN KEY ("collegeId") REFERENCES "College"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill existing single-college staff assignments
INSERT INTO "AdminUserCollege" ("adminUserId", "collegeId")
SELECT "id", "collegeId" FROM "AdminUser" WHERE "collegeId" IS NOT NULL
ON CONFLICT DO NOTHING;
