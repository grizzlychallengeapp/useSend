CREATE TABLE "InboundMail" (
  "teamId" INTEGER NOT NULL,
  "domainId" INTEGER NOT NULL,
  "sesMessageId" TEXT NOT NULL,
  "recipient" TEXT NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "mime" BYTEA NOT NULL,
  CONSTRAINT "InboundMail_pkey" PRIMARY KEY ("domainId", "sesMessageId"),
  CONSTRAINT "InboundMail_domainId_fkey" FOREIGN KEY ("domainId") REFERENCES "Domain"("id") ON DELETE CASCADE
);

CREATE INDEX "InboundMail_teamId_domainId_receivedAt_idx"
  ON "InboundMail" ("teamId", "domainId", "receivedAt");
