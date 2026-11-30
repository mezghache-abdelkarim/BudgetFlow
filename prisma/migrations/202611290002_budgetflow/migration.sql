-- CreateEnum
CREATE TYPE "AccountType" AS ENUM ('CHECKING', 'SAVINGS', 'CREDIT_CARD');

-- DropIndex
DROP INDEX "Budget_userId_categoryId_key";

-- AlterTable
ALTER TABLE "Budget" ADD COLUMN     "month" TEXT NOT NULL DEFAULT 'template',
ALTER COLUMN "amount" SET DATA TYPE DECIMAL(19,2);

-- AlterTable
ALTER TABLE "RecurringTransaction" ALTER COLUMN "amount" SET DATA TYPE DECIMAL(19,2);

-- AlterTable
ALTER TABLE "BankAccount" ADD COLUMN     "openingBalance" DECIMAL(19,2) NOT NULL DEFAULT 0,
ADD COLUMN     "type" "AccountType" NOT NULL DEFAULT 'CHECKING',
ALTER COLUMN "balance" SET DATA TYPE DECIMAL(19,2);

-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "importKey" TEXT,
ADD COLUMN     "occurrenceKey" TEXT,
ADD COLUMN     "transferId" TEXT,
ADD COLUMN     "transferLeg" TEXT,
ALTER COLUMN "amount" SET DATA TYPE DECIMAL(19,2);

-- CreateTable
CREATE TABLE "SavingsGoal" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "target" DECIMAL(19,2) NOT NULL,
    "deadline" DATE,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SavingsGoal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SavingsContribution" (
    "id" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "amount" DECIMAL(19,2) NOT NULL,
    "date" DATE NOT NULL,
    "note" TEXT,
    "requestId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavingsContribution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuthAttempt" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "resetAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuthAttempt_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "SavingsGoal_userId_idx" ON "SavingsGoal"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SavingsContribution_goalId_requestId_key" ON "SavingsContribution"("goalId", "requestId");

-- CreateIndex
CREATE UNIQUE INDEX "Budget_userId_categoryId_currency_month_key" ON "Budget"("userId", "categoryId", "currency", "month");

-- CreateIndex
CREATE UNIQUE INDEX "Transaction_occurrenceKey_key" ON "Transaction"("occurrenceKey");

-- CreateIndex
CREATE UNIQUE INDEX "Transaction_accountId_importKey_key" ON "Transaction"("accountId", "importKey");

-- CreateIndex
CREATE UNIQUE INDEX "Transaction_transferId_transferLeg_key" ON "Transaction"("transferId", "transferLeg");

-- AddForeignKey
ALTER TABLE "SavingsGoal" ADD CONSTRAINT "SavingsGoal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavingsGoal" ADD CONSTRAINT "SavingsGoal_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "BankAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavingsContribution" ADD CONSTRAINT "SavingsContribution_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "SavingsGoal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Preserve stored balances; historical transfers must be reviewed, not guessed.
UPDATE "BankAccount" a SET "openingBalance" = a.balance - COALESCE((SELECT SUM(t.amount) FROM "Transaction" t WHERE t."accountId"=a.id),0);
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_amount_positive" CHECK (amount > 0);
ALTER TABLE "SavingsGoal" ADD CONSTRAINT "SavingsGoal_target_positive" CHECK (target > 0);
ALTER TABLE "SavingsContribution" ADD CONSTRAINT "SavingsContribution_amount_positive" CHECK (amount > 0);
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_nonzero" CHECK (amount <> 0);
