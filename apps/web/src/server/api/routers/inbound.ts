import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { EmailRenderer } from "@usesend/email-editor/src/renderer";
import { createTRPCRouter, teamProcedure } from "~/server/api/trpc";
import { readInboundMessage } from "~/server/service/inbound-reply";
import { inboundReplyDocument } from "~/server/service/inbound-reply-document";
import { readSelfHostedMailSettings } from "~/server/service/self-hosted-mail-bootstrap";
import { sendEmail } from "~/server/service/email-service";
import { IdempotencyService } from "~/server/service/idempotency-service";
import { db } from "~/server/db";

const messageId = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const pageSize = 25;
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

async function readMessage(
  mailbox: { teamId: number; recipient: string; domainId: number },
  sesMessageId: string,
) {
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

export const inboundRouter = createTRPCRouter({
  list: schoolMailbox
    .input(z.object({ page: z.number().int().min(1).max(1000) }))
    .query(async ({ ctx: { mailbox }, input }) => {
      const messages = await db.$queryRaw<
        { id: string; receivedAt: Date; header: Uint8Array }[]
      >`
        SELECT "sesMessageId" AS id, "receivedAt",
          substring(mime from 1 for 8192) AS header
        FROM "InboundMail"
        WHERE "teamId" = ${mailbox.teamId} AND "domainId" = ${mailbox.domainId}
          AND recipient = ${mailbox.recipient}
        ORDER BY "receivedAt" DESC, "sesMessageId"
        LIMIT ${pageSize + 1} OFFSET ${(input.page - 1) * pageSize}
      `;
      return {
        hasNext: messages.length > pageSize,
        messages: await Promise.all(
          messages
            .slice(0, pageSize)
            .map(async ({ id, receivedAt, header }) => {
              const { from, fromName, subject } = await readInboundMessage(
                header,
                true,
              );
              return { id, receivedAt, from, fromName, subject };
            }),
        ),
      };
    }),
  message: schoolMailbox.input(messageId).query(async ({ ctx, input }) => {
    const { headers, ...message } = await readMessage(ctx.mailbox, input);
    return { ...message, schoolAddress: ctx.mailbox.recipient };
  }),
  reply: schoolMailbox
    .input(
      z.object({
        messageId,
        text: z.string().trim().min(1).max(20_000),
        content: inboundReplyDocument,
        requestId: z.string().uuid(),
      }),
    )
    .mutation(async ({ ctx: { mailbox }, input }) => {
      const message = await readMessage(mailbox, input.messageId);
      if (!message.replyTo)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This message has no single reply address.",
        });
      const outgoing = {
        teamId: mailbox.teamId,
        from: mailbox.recipient,
        to: message.replyTo,
        replyTo: mailbox.recipient,
        subject: message.replySubject,
        text: input.text,
        headers: message.headers,
      };
      return IdempotencyService.withIdempotency({
        teamId: mailbox.teamId,
        idemKey: "inbound-reply:" + input.requestId,
        payload: {
          ...outgoing,
          messageId: input.messageId,
          content: input.content,
        },
        operation: async () => {
          const html = await new EmailRenderer(input.content).render();
          return { id: (await sendEmail({ ...outgoing, html })).id };
        },
        extractEmailIds: ({ id }) => [id],
        formatCachedResponse: ([id]) => ({ id: id! }),
        logContext: "inbound reply",
      });
    }),
});
