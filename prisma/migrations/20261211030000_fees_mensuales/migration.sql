-- AlterTable
ALTER TABLE "ExpenseCategory" ADD COLUMN     "infrastructure" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Receivable" ADD COLUMN     "feeId" TEXT,
ADD COLUMN     "feePeriod" TEXT;

-- CreateTable
CREATE TABLE "ProjectFee" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "dayOfMonth" INTEGER NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "concept" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectFee_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProjectFee_projectId_active_idx" ON "ProjectFee"("projectId", "active");

-- CreateIndex
CREATE INDEX "ProjectFee_active_idx" ON "ProjectFee"("active");

-- CreateIndex
CREATE UNIQUE INDEX "Receivable_feeId_feePeriod_key" ON "Receivable"("feeId", "feePeriod");

-- AddForeignKey
ALTER TABLE "Receivable" ADD CONSTRAINT "Receivable_feeId_fkey" FOREIGN KEY ("feeId") REFERENCES "ProjectFee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectFee" ADD CONSTRAINT "ProjectFee_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

