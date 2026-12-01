-- AlterEnum
ALTER TYPE "AccountStatus" ADD VALUE 'DROPOUT';

-- AlterTable
ALTER TABLE "Student" ADD COLUMN     "dropoutReason" TEXT,
ADD COLUMN     "droppedOutAt" TIMESTAMP(3);
