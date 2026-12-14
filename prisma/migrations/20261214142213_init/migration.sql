-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "avatarImageId" TEXT,
    "locationName" TEXT,
    "latitude" REAL,
    "longitude" REAL,
    "timezone" TEXT NOT NULL DEFAULT 'Europe/Paris',
    "settings" JSONB NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Image" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "garmentId" TEXT,
    "kind" TEXT NOT NULL,
    "originalExt" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "bytes" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Image_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Image_garmentId_fkey" FOREIGN KEY ("garmentId") REFERENCES "Garment" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Garment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "category" TEXT,
    "subcategory" TEXT,
    "pattern" TEXT,
    "fit" TEXT,
    "length" TEXT,
    "formality" INTEGER,
    "warmth" INTEGER,
    "materialLabel" TEXT,
    "materialEstimate" TEXT,
    "brand" TEXT,
    "size" TEXT,
    "notes" TEXT,
    "favorite" BOOLEAN NOT NULL DEFAULT false,
    "availability" TEXT NOT NULL DEFAULT 'available',
    "status" TEXT NOT NULL DEFAULT 'draft',
    "fieldSources" JSONB NOT NULL,
    "primaryImageId" TEXT,
    "wearCount" INTEGER NOT NULL DEFAULT 0,
    "lastWornOn" TEXT,
    "acquiredOn" TEXT,
    "archivedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Garment_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GarmentWearer" (
    "garmentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    PRIMARY KEY ("garmentId", "userId"),
    CONSTRAINT "GarmentWearer_garmentId_fkey" FOREIGN KEY ("garmentId") REFERENCES "Garment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "GarmentWearer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GarmentColor" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "garmentId" TEXT NOT NULL,
    "hex" TEXT NOT NULL,
    "l" REAL NOT NULL,
    "c" REAL NOT NULL,
    "h" REAL NOT NULL,
    "family" TEXT NOT NULL,
    "name" TEXT,
    "proportion" REAL NOT NULL,
    "isNeutral" BOOLEAN NOT NULL,
    "rank" INTEGER NOT NULL,
    CONSTRAINT "GarmentColor_garmentId_fkey" FOREIGN KEY ("garmentId") REFERENCES "Garment" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GarmentSeason" (
    "garmentId" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    PRIMARY KEY ("garmentId", "value"),
    CONSTRAINT "GarmentSeason_garmentId_fkey" FOREIGN KEY ("garmentId") REFERENCES "Garment" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GarmentOccasion" (
    "garmentId" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    PRIMARY KEY ("garmentId", "value"),
    CONSTRAINT "GarmentOccasion_garmentId_fkey" FOREIGN KEY ("garmentId") REFERENCES "Garment" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GarmentStyle" (
    "garmentId" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    PRIMARY KEY ("garmentId", "value"),
    CONSTRAINT "GarmentStyle_garmentId_fkey" FOREIGN KEY ("garmentId") REFERENCES "Garment" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GarmentAnalysis" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "garmentId" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL,
    "output" JSONB NOT NULL,
    "durationMs" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GarmentAnalysis_garmentId_fkey" FOREIGN KEY ("garmentId") REFERENCES "Garment" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "StyleProfile" (
    "userId" TEXT NOT NULL PRIMARY KEY,
    "questionnaire" JSONB NOT NULL,
    "questionnaireVersion" INTEGER NOT NULL DEFAULT 1,
    "questionnaireCompletedAt" DATETIME,
    "derived" JSONB NOT NULL,
    "derivedAt" DATETIME,
    "portrait" TEXT,
    "pinned" JSONB NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "StyleProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Inspiration" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "imageId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "note" TEXT,
    "analysis" JSONB,
    "analysisStatus" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Inspiration_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Inspiration_imageId_fkey" FOREIGN KEY ("imageId") REFERENCES "Image" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InspirationTag" (
    "inspirationId" TEXT NOT NULL,
    "dimension" TEXT NOT NULL,
    "key" TEXT NOT NULL,

    PRIMARY KEY ("inspirationId", "dimension", "key"),
    CONSTRAINT "InspirationTag_inspirationId_fkey" FOREIGN KEY ("inspirationId") REFERENCES "Inspiration" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AiJob" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "payload" JSONB NOT NULL,
    "result" JSONB,
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" DATETIME,
    "finishedAt" DATETIME,
    CONSTRAINT "AiJob_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "User_name_key" ON "User"("name");

-- CreateIndex
CREATE INDEX "Image_garmentId_idx" ON "Image"("garmentId");

-- CreateIndex
CREATE INDEX "Image_ownerId_kind_idx" ON "Image"("ownerId", "kind");

-- CreateIndex
CREATE INDEX "Garment_ownerId_category_idx" ON "Garment"("ownerId", "category");

-- CreateIndex
CREATE INDEX "Garment_availability_idx" ON "Garment"("availability");

-- CreateIndex
CREATE INDEX "Garment_lastWornOn_idx" ON "Garment"("lastWornOn");

-- CreateIndex
CREATE INDEX "GarmentColor_garmentId_idx" ON "GarmentColor"("garmentId");

-- CreateIndex
CREATE INDEX "GarmentColor_family_idx" ON "GarmentColor"("family");

-- CreateIndex
CREATE INDEX "GarmentAnalysis_garmentId_idx" ON "GarmentAnalysis"("garmentId");

-- CreateIndex
CREATE UNIQUE INDEX "Inspiration_imageId_key" ON "Inspiration"("imageId");

-- CreateIndex
CREATE INDEX "Inspiration_userId_createdAt_idx" ON "Inspiration"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "AiJob_status_createdAt_idx" ON "AiJob"("status", "createdAt");
