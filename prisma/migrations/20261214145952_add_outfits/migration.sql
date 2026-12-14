-- CreateTable
CREATE TABLE "Outfit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "forDate" TEXT NOT NULL,
    "occasion" TEXT NOT NULL,
    "title" TEXT,
    "weather" JSONB,
    "score" REAL NOT NULL,
    "scoreBreakdown" JSONB NOT NULL,
    "explanation" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'proposed',
    "signature" TEXT NOT NULL,
    "engineVersion" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Outfit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "OutfitItem" (
    "outfitId" TEXT NOT NULL,
    "garmentId" TEXT NOT NULL,
    "slot" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    PRIMARY KEY ("outfitId", "garmentId"),
    CONSTRAINT "OutfitItem_outfitId_fkey" FOREIGN KEY ("outfitId") REFERENCES "Outfit" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "OutfitItem_garmentId_fkey" FOREIGN KEY ("garmentId") REFERENCES "Garment" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "OutfitFeedback" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "outfitId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "reasons" JSONB NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OutfitFeedback_outfitId_fkey" FOREIGN KEY ("outfitId") REFERENCES "Outfit" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "OutfitFeedback_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WearLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "garmentId" TEXT NOT NULL,
    "outfitId" TEXT,
    "wornOn" TEXT NOT NULL,
    CONSTRAINT "WearLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "WearLog_garmentId_fkey" FOREIGN KEY ("garmentId") REFERENCES "Garment" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "WearLog_outfitId_fkey" FOREIGN KEY ("outfitId") REFERENCES "Outfit" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Outfit_userId_forDate_idx" ON "Outfit"("userId", "forDate");

-- CreateIndex
CREATE INDEX "Outfit_userId_signature_idx" ON "Outfit"("userId", "signature");

-- CreateIndex
CREATE INDEX "OutfitItem_garmentId_idx" ON "OutfitItem"("garmentId");

-- CreateIndex
CREATE UNIQUE INDEX "OutfitFeedback_outfitId_userId_key" ON "OutfitFeedback"("outfitId", "userId");

-- CreateIndex
CREATE INDEX "WearLog_garmentId_wornOn_idx" ON "WearLog"("garmentId", "wornOn");

-- CreateIndex
CREATE INDEX "WearLog_userId_wornOn_idx" ON "WearLog"("userId", "wornOn");

-- CreateIndex
CREATE UNIQUE INDEX "WearLog_userId_garmentId_wornOn_key" ON "WearLog"("userId", "garmentId", "wornOn");
