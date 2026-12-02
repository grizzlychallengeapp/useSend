import { db } from "~/server/db";
import {
  inboxMessageReference,
  inboxTeam,
} from "~/server/service/dashboard-inbound-mail";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ domainId: string; messageId: string }> },
) {
  const teamId = await inboxTeam();
  const headers = { "cache-control": "private, no-store" };
  if (!teamId) return new Response(null, { status: 403, headers });
  const reference = inboxMessageReference(await params);
  const message =
    reference &&
    (await db.inboundMail.findFirst({
      where: { teamId, ...reference },
      select: { mime: true },
    }));
  if (!message) return new Response(null, { status: 404, headers });
  return new Response(Uint8Array.from(message.mime).buffer, {
    headers: {
      ...headers,
      "content-type": "message/rfc822",
      "content-disposition": 'attachment; filename="received.eml"',
      "x-content-type-options": "nosniff",
    },
  });
}
