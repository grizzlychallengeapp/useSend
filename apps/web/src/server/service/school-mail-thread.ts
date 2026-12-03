import { Prisma, type EmailStatus } from "@prisma/client";
import { db } from "~/server/db";
import { readInboundMessage } from "./inbound-reply";
import { inboundThreadKeys } from "./mail-thread-keys";

export type SchoolMailbox = {
  teamId: number;
  recipient: string;
  domainId: number;
};
type Direction = "received" | "outgoing";
type ThreadRow = {
  id: string;
  direction: Direction;
  date: Date;
  header: Uint8Array | null;
  from: string | null;
  to: string[];
  subject: string | null;
  preview: string | null;
  status: EmailStatus | null;
  accepted: boolean;
};

export function schoolInboundScope({
  teamId,
  domainId,
  recipient,
}: SchoolMailbox) {
  return Prisma.sql`"teamId" = ${teamId} AND "domainId" = ${domainId}
    AND recipient = ${recipient}`;
}

export function schoolSentScope({
  teamId,
  domainId,
  recipient,
}: SchoolMailbox) {
  const suffix = `<${recipient}>`;
  return Prisma.sql`"teamId" = ${teamId} AND "domainId" = ${domainId}
    AND (lower("from") = ${recipient}
      OR right(lower("from"), length(${suffix}::text)) = ${suffix})`;
}

const outgoingThreadKeys = Prisma.sql`array_remove(ARRAY[
  'out:' || id, 'ses:' || "sesEmailId",
  'in:' || "inboundReplyToId", 'out:' || "inReplyToId"
], NULL)`;

function threadSendStatus(
  status: EmailStatus | null,
  accepted: boolean,
): "sending" | "sent" | "failed" {
  switch (status) {
    case "QUEUED":
    case "SCHEDULED":
      return accepted ? "sent" : "sending";
    case "FAILED":
    case "CANCELLED":
    case "SUPPRESSED":
    case "BOUNCED":
    case "REJECTED":
    case "RENDERING_FAILURE":
      return "failed";
    default:
      return "sent";
  }
}

// Read the header of each legacy receipt once. New receipts are indexed on ingestion.
async function indexLegacyReceipts(mailbox: SchoolMailbox) {
  for (;;) {
    const batch = await db.$queryRaw<{ id: string; header: Uint8Array }[]>`
      SELECT "sesMessageId" AS id, substring(mime from 1 for 65536) AS header
      FROM "InboundMail"
      WHERE ${schoolInboundScope(mailbox)} AND "threadKeys" = ARRAY[]::text[]
      LIMIT 32
    `;
    if (batch.length === 0) return;
    await Promise.all(
      batch.map(({ id, header }) =>
        db.inboundMail.updateMany({
          where: {
            ...mailbox,
            sesMessageId: id,
            threadKeys: { isEmpty: true },
          },
          data: { threadKeys: inboundThreadKeys(id, header) },
        }),
      ),
    );
  }
}

export async function listSchoolInboxConversations(
  mailbox: SchoolMailbox,
  offset: number,
  limit: number,
) {
  await indexLegacyReceipts(mailbox);
  const rows = await db.$queryRaw<{ id: string | null; keys: string[] }[]>`
    WITH receipts AS (
      SELECT "sesMessageId" AS id, "threadKeys" AS keys, "receivedAt" AS date
      FROM "InboundMail" WHERE ${schoolInboundScope(mailbox)}
    )
    SELECT id, keys, date FROM receipts
    UNION ALL
    SELECT NULL AS id, ${outgoingThreadKeys} AS keys, NULL AS date
    FROM "Email" WHERE ${schoolSentScope(mailbox)}
      AND (
        "inboundReplyToId" IS NOT NULL OR "inReplyToId" IS NOT NULL
        OR id IN (
          SELECT "inReplyToId" FROM "Email" WHERE ${schoolSentScope(mailbox)}
            AND "inReplyToId" IS NOT NULL
        )
        OR "sesEmailId" IN (
          SELECT substring(key from 5) FROM receipts
          CROSS JOIN LATERAL unnest(keys) AS key
          WHERE key LIKE 'ses:%'
        )
      )
    ORDER BY date DESC NULLS LAST, id
  `;

  // Resolve the connected sets using only message keys. Load MIME for the page
  // of selected receipts after grouping, since a reply can link to any page.
  const parents = new Map<string, string>();
  function root(key: string): string {
    let parent = parents.get(key);
    while (parent !== undefined) {
      const grandparent = parents.get(parent);
      if (grandparent !== undefined) parents.set(key, grandparent);
      key = parent;
      parent = grandparent;
    }
    return key;
  }
  for (const { keys } of rows) {
    const first = keys[0];
    if (first === undefined) continue;
    const group = root(first);
    for (const key of keys.slice(1)) {
      const other = root(key);
      if (other !== group) parents.set(other, group);
    }
  }

  const seen = new Set<string>();
  const conversations = new Map<
    string,
    { id: string; receivedIds: string[]; sentCount: number }
  >();
  for (const { id, keys } of rows) {
    const group = root(keys[0] ?? `in:${id}`);
    const conversation = conversations.get(group);
    if (conversation) {
      if (id === null) conversation.sentCount++;
      else conversation.receivedIds.push(id);
      continue;
    }
    if (id === null || seen.has(group) || conversations.size === limit)
      continue;
    seen.add(group);
    if (seen.size <= offset) continue;
    conversations.set(group, { id, receivedIds: [id], sentCount: 0 });
  }
  return [...conversations.values()];
}

export async function readSchoolMailThread(
  mailbox: SchoolMailbox,
  direction: Direction,
  id: string,
) {
  await indexLegacyReceipts(mailbox);
  const seed = `${direction === "received" ? "in" : "out"}:${id}`;
  const inbound = schoolInboundScope(mailbox);
  const outbound = schoolSentScope(mailbox);

  // Each key is visited once, including when References contains a cycle.
  const rows = await db.$queryRaw<ThreadRow[]>`
    WITH RECURSIVE keys(value) AS (
      SELECT ${seed}::text
      UNION
      SELECT neighbor.value FROM keys
      CROSS JOIN LATERAL (
        SELECT unnest("threadKeys") AS value
        FROM "InboundMail" WHERE ${inbound} AND "threadKeys" @> ARRAY[keys.value]
        UNION ALL
        SELECT unnest(${outgoingThreadKeys}) AS value
        FROM "Email" WHERE ${outbound} AND (
          (keys.value LIKE 'out:%' AND (id = substring(keys.value from 5)
            OR "inReplyToId" = substring(keys.value from 5)))
          OR (keys.value LIKE 'ses:%' AND "sesEmailId" = substring(keys.value from 5))
          OR (keys.value LIKE 'in:%' AND "inboundReplyToId" = substring(keys.value from 4))
        )
      ) neighbor
      WHERE neighbor.value IS NOT NULL
    )
    SELECT "sesMessageId" AS id, 'received' AS direction, "receivedAt" AS date,
      substring(mime from 1 for 8192) AS header, NULL::text AS "from",
      ARRAY[recipient] AS "to", NULL::text AS subject, NULL::text AS preview,
      NULL::"EmailStatus" AS status, false AS accepted
    FROM "InboundMail" WHERE ${inbound} AND "threadKeys" && ARRAY(SELECT value FROM keys)
    UNION ALL
    SELECT id, 'outgoing' AS direction, "createdAt" AS date, NULL::bytea AS header,
      "from", "to", subject, left(text, 160) AS preview,
      "latestStatus" AS status, "sesEmailId" IS NOT NULL AS accepted
    FROM "Email" WHERE ${outbound} AND ('out:' || id) IN (SELECT value FROM keys)
    ORDER BY date, direction, id
  `;
  if (!rows.some((row) => row.direction === direction && row.id === id))
    return null;

  return Promise.all(
    rows.map(async (row) => {
      const { id, date, to } = row;
      if (row.direction === "received" && row.header) {
        const mail = await readInboundMessage(row.header, true);
        return {
          id,
          date,
          to,
          direction: "received" as const,
          from: mail.from,
          fromName: mail.fromName,
          subject: mail.subject,
          preview: mail.text.slice(0, 160),
          replyTo: mail.replyTo,
          replySubject: mail.replySubject,
        };
      }
      return {
        id,
        date,
        to,
        direction: "outgoing" as const,
        from: row.from,
        subject: row.subject ?? "(No subject)",
        preview: row.preview ?? "",
        status: threadSendStatus(row.status, row.accepted),
      };
    }),
  );
}
