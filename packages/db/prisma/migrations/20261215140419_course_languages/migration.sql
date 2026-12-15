-- AlterTable
ALTER TABLE "User" ADD COLUMN     "courseLanguages" TEXT[] DEFAULT ARRAY[]::TEXT[];
