-- CreateTable
CREATE TABLE "StyleSignal" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "dimension" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "weight" REAL NOT NULL,
    "refType" TEXT,
    "refId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StyleSignal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ColorProfile" (
    "userId" TEXT NOT NULL PRIMARY KEY,
    "undertone" TEXT,
    "value" TEXT,
    "chroma" TEXT,
    "contrast" TEXT,
    "season" TEXT,
    "confidence" TEXT,
    "source" TEXT,
    "answers" JSONB,
    "measurements" JSONB,
    "recommendedPalette" JSONB,
    "likedPalette" JSONB NOT NULL,
    "photoImageId" TEXT,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ColorProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WishlistItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT,
    "subcategory" TEXT,
    "colorHex" TEXT,
    "colorFamily" TEXT,
    "formality" INTEGER,
    "warmth" INTEGER,
    "attributes" JSONB,
    "imageId" TEXT,
    "origin" TEXT NOT NULL,
    "versatility" JSONB,
    "status" TEXT NOT NULL DEFAULT 'idea',
    "boughtGarmentId" TEXT,
    "analysisStatus" TEXT NOT NULL DEFAULT 'none',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "WishlistItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "StyleSignal_userId_dimension_key_idx" ON "StyleSignal"("userId", "dimension", "key");

-- CreateIndex
CREATE INDEX "StyleSignal_userId_createdAt_idx" ON "StyleSignal"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "StyleSignal_userId_refType_refId_idx" ON "StyleSignal"("userId", "refType", "refId");

-- CreateIndex
CREATE INDEX "WishlistItem_userId_status_idx" ON "WishlistItem"("userId", "status");
