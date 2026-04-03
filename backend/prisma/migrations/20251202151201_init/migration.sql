-- CreateTable
CREATE TABLE "Deal" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyName" TEXT NOT NULL,
    "website" TEXT,
    "stage" TEXT,
    "yearFounded" INTEGER,
    "country" TEXT,
    "theme" TEXT,
    "fundingRequested" TEXT,
    "summary" TEXT NOT NULL,
    "sourceDocuments" TEXT NOT NULL,
    "emailSubject" TEXT,
    "emailFrom" TEXT,
    "emailReceivedAt" DATETIME,
    "processedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE INDEX "Deal_companyName_idx" ON "Deal"("companyName");

-- CreateIndex
CREATE INDEX "Deal_theme_idx" ON "Deal"("theme");

-- CreateIndex
CREATE INDEX "Deal_processedAt_idx" ON "Deal"("processedAt");
