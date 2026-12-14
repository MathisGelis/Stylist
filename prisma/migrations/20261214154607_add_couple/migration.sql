-- CreateTable
CREATE TABLE "CouplePairing" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdById" TEXT NOT NULL,
    "userAId" TEXT NOT NULL,
    "userBId" TEXT NOT NULL,
    "outfitAId" TEXT NOT NULL,
    "outfitBId" TEXT NOT NULL,
    "forDate" TEXT NOT NULL,
    "occasion" TEXT NOT NULL,
    "pairScore" REAL NOT NULL,
    "pairBreakdown" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'proposed',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CouplePairing_outfitAId_fkey" FOREIGN KEY ("outfitAId") REFERENCES "Outfit" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CouplePairing_outfitBId_fkey" FOREIGN KEY ("outfitBId") REFERENCES "Outfit" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PairFeedback" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "pairingId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PairFeedback_pairingId_fkey" FOREIGN KEY ("pairingId") REFERENCES "CouplePairing" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "CouplePairing_userAId_forDate_idx" ON "CouplePairing"("userAId", "forDate");

-- CreateIndex
CREATE INDEX "CouplePairing_userBId_forDate_idx" ON "CouplePairing"("userBId", "forDate");

-- CreateIndex
CREATE UNIQUE INDEX "PairFeedback_pairingId_userId_key" ON "PairFeedback"("pairingId", "userId");
