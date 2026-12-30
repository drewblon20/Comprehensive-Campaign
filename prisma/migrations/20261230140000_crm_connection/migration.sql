-- Live CRM connections (Raiser's Edge NXT first) and the CRM ID of reports sent there.
CREATE TABLE "CrmConnection" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'connected',
    "accessToken" TEXT NOT NULL,
    "refreshToken" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "environmentId" TEXT NOT NULL DEFAULT '',
    "environmentName" TEXT NOT NULL DEFAULT '',
    "listId" TEXT NOT NULL DEFAULT '',
    "listName" TEXT NOT NULL DEFAULT '',
    "writeBack" BOOLEAN NOT NULL DEFAULT false,
    "lastSyncAt" TIMESTAMP(3),
    "lastResult" TEXT NOT NULL DEFAULT '',
    "syncState" TEXT NOT NULL DEFAULT '',
    "connectedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CrmConnection_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CrmConnection_orgId_key" ON "CrmConnection"("orgId");
ALTER TABLE "CrmConnection" ADD CONSTRAINT "CrmConnection_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ContactReport" ADD COLUMN "crmPushedId" TEXT;
ALTER TABLE "Prospect" ADD COLUMN "crmRecordId" TEXT;
