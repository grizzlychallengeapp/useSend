ALTER TABLE "InboundMail" ADD COLUMN "threadKeys" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Email" ADD COLUMN "inboundReplyToId" TEXT;

CREATE INDEX "InboundMail_threadKeys_idx" ON "InboundMail" USING GIN ("threadKeys");
CREATE INDEX "Email_teamId_domainId_inboundReplyToId_idx" ON "Email" ("teamId", "domainId", "inboundReplyToId");
