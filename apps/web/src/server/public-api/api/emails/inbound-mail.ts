import { createRoute, z } from "@hono/zod-openapi";
import { db } from "~/server/db";
import type { PublicAPIApp } from "~/server/public-api/hono";

const metadata = z.object({
  domainId: z.number().int().positive(),
  sesMessageId: z.string(),
  recipient: z.string(),
  receivedAt: z.string().datetime(),
});
const summaries = createRoute({
  method: "get",
  path: "/v1/inbound",
  responses: {
    200: {
      description: "Messages received for domains accessible by this API key",
      content: { "application/json": { schema: z.array(metadata) } },
    },
  },
});
const download = createRoute({
  method: "get",
  path: "/v1/inbound/{domainId}/{messageId}",
  request: {
    params: z.object({
      domainId: z.coerce.number().int().positive(),
      messageId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
    }),
  },
  responses: {
    200: { description: "Received message in RFC 822 format" },
    404: { description: "Message does not exist in the key's scope" },
  },
});

export function inboundMail(app: PublicAPIApp) {
  app.openapi(summaries, async (c) => {
    const { id: teamId, apiKey } = c.var.team;
    const messages = await db.inboundMail.findMany({
      where: { teamId, domainId: apiKey.domainId ?? undefined },
      select: {
        domainId: true,
        sesMessageId: true,
        recipient: true,
        receivedAt: true,
      },
      orderBy: [{ receivedAt: "desc" }, { sesMessageId: "asc" }],
      take: 100,
    });
    c.header("cache-control", "no-store");
    return c.json(
      messages.map((message) => ({
        ...message,
        receivedAt: message.receivedAt.toISOString(),
      })),
      200,
    );
  });
  app.openapi(download, async (c) => {
    const { domainId, messageId } = c.req.valid("param");
    const { id: teamId, apiKey } = c.var.team;
    const message =
      apiKey.domainId === null || apiKey.domainId === domainId
        ? await db.inboundMail.findFirst({
            where: { teamId, domainId, sesMessageId: messageId },
            select: { mime: true },
          })
        : null;
    if (!message) return c.body(null, 404);
    return c.body(Uint8Array.from(message.mime).buffer, 200, {
      "cache-control": "no-store",
      "content-type": "message/rfc822",
      "content-disposition": 'attachment; filename="received.eml"',
      "x-content-type-options": "nosniff",
    });
  });
}
