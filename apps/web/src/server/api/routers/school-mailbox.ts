import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { EmailRenderer } from "@usesend/email-editor/src/renderer";
import type { EmailStatus } from "@prisma/client";
import { createTRPCRouter, teamProcedure } from "~/server/api/trpc";
import { readInboundMessage } from "~/server/service/inbound-reply";
import { inboundReplyDocument } from "~/server/service/inbound-reply-document";
import { readSelfHostedMailSettings } from "~/server/service/self-hosted-mail-bootstrap";
import { sendEmail } from "~/server/service/email-service";
import { IdempotencyService } from "~/server/service/idempotency-service";
import { db } from "~/server/db";

const messageId = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const pageSize = 25;
const draft = z.object({
  text: z.string().trim().min(1).max(20_000),
  content: inboundReplyDocument,
  requestId: z.string().uuid(),
});

type Mailbox = { teamId: number; recipient: string; domainId: number };
type MailRow = { id: string; date: Date } & (
  | { direction: "received"; header: Uint8Array }
  | {
      direction: "outgoing";
      to: string[];
      subject: string;
      status: EmailStatus;
    }
);

const schoolMailbox = teamProcedure.use(async ({ ctx, next }) => {
  if (!ctx.session.schoolDashboardOrigin) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
  const settings = readSelfHostedMailSettings();
  if (!settings) throw new TRPCError({ code: "NOT_FOUND" });
  const domain = await db.domain.findFirst({
    where: {
      teamId: ctx.team.id,
      externalSesIdentity: true,
      name: settings.sender.split("@")[1],
    },
    select: { id: true },
  });
  if (!domain) throw new TRPCError({ code: "NOT_FOUND" });
  return next({
    ctx: {
      mailbox: {
        teamId: ctx.team.id,
        recipient: settings.sender,
        domainId: domain.id,
      },
    },
  });
});

async function readMessage(mailbox: Mailbox, sesMessageId: string) {
  const message = await db.inboundMail.findFirst({
    where: { ...mailbox, sesMessageId },
    select: { mime: true, receivedAt: true },
  });
  if (!message) throw new TRPCError({ code: "NOT_FOUND" });
  return {
    receivedAt: message.receivedAt,
    ...(await readInboundMessage(message.mime)),
  };
}

function queueSchoolMessage(
  mailbox: Mailbox,
  input: z.output<typeof draft>,
  envelope: { to: string; subject: string; headers?: Record<string, string> },
  kind: "reply" | "compose",
) {
  const outgoing = {
    ...envelope,
    teamId: mailbox.teamId,
    from: mailbox.recipient,
    replyTo: mailbox.recipient,
    text: input.text,
  };
  return IdempotencyService.withIdempotency({
    teamId: mailbox.teamId,
    idemKey: `school-${kind}:${input.requestId}`,
    payload: { ...outgoing, content: input.content },
    operation: async () => {
      const html = await new EmailRenderer(input.content).render();
      return { id: (await sendEmail({ ...outgoing, html })).id };
    },
    extractEmailIds: ({ id }) => [id],
    formatCachedResponse: ([id]) => ({ id: id! }),
    logContext: `school mail ${kind}`,
  });
}

export const schoolMailboxRouter = createTRPCRouter({
  list: schoolMailbox
    .input(z.object({ page: z.number().int().min(1).max(1000) }))
    .query(async ({ ctx: { mailbox }, input }) => {
      const addressSuffix = "<" + mailbox.recipient + ">";
      const messages = await db.$queryRaw<MailRow[]>`
        WITH page AS (
          SELECT id, "createdAt" AS date, 'outgoing' AS direction, subject,
            "to", "latestStatus" AS status
          FROM "Email"
          WHERE "teamId" = ${mailbox.teamId} AND "domainId" = ${mailbox.domainId}
            AND (lower("from") = ${mailbox.recipient}
              OR right(lower("from"), length(${addressSuffix}::text)) = ${addressSuffix})
          UNION ALL
          SELECT "sesMessageId", "receivedAt", 'received', NULL, NULL, NULL
          FROM "InboundMail"
          WHERE "teamId" = ${mailbox.teamId} AND "domainId" = ${mailbox.domainId}
            AND recipient = ${mailbox.recipient}
          ORDER BY date DESC, direction, id
          LIMIT ${pageSize + 1} OFFSET ${(input.page - 1) * pageSize}
        )
        SELECT page.*, substring(inbound.mime from 1 for 8192) AS header
        FROM page
        LEFT JOIN "InboundMail" inbound ON page.direction = 'received'
          AND inbound."teamId" = ${mailbox.teamId}
          AND inbound."domainId" = ${mailbox.domainId}
          AND inbound."sesMessageId" = page.id
        ORDER BY page.date DESC, page.direction, page.id
      `;
      return {
        sender: mailbox.recipient,
        hasNext: messages.length > pageSize,
        messages: await Promise.all(
          messages.slice(0, pageSize).map(async (message) => {
            const { id, date, direction } = message;
            if (direction === "outgoing") {
              return {
                id,
                date,
                direction,
                subject: message.subject,
                to: message.to,
                status: message.status,
              };
            }
            const { from, fromName, subject } = await readInboundMessage(
              message.header,
              true,
            );
            return { id, date, direction, from, fromName, subject };
          }),
        ),
      };
    }),
  message: schoolMailbox.input(messageId).query(async ({ ctx, input }) => {
    const { headers, ...message } = await readMessage(ctx.mailbox, input);
    return { ...message, schoolAddress: ctx.mailbox.recipient };
  }),
  reply: schoolMailbox
    .input(draft.extend({ messageId }))
    .mutation(async ({ ctx: { mailbox }, input }) => {
      const message = await readMessage(mailbox, input.messageId);
      if (!message.replyTo)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This message has no single reply address.",
        });
      return queueSchoolMessage(
        mailbox,
        input,
        {
          to: message.replyTo,
          subject: message.replySubject,
          headers: message.headers,
        },
        "reply",
      );
    }),
  compose: schoolMailbox
    .input(
      draft.extend({
        to: z.string().trim().max(254).email(),
        subject: z
          .string()
          .trim()
          .min(1)
          .max(496)
          .regex(/^[^\r\n\0]+$/),
      }),
    )
    .mutation(({ ctx: { mailbox }, input }) =>
      queueSchoolMessage(
        mailbox,
        input,
        { to: input.to, subject: input.subject },
        "compose",
      ),
    ),
});
