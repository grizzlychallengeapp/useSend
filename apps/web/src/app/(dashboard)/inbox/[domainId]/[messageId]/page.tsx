import { H1 } from "@usesend/ui";
import { Button } from "@usesend/ui/src/button";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "~/server/db";
import { appPath } from "~/lib/app-path";
import {
  inboxMessageReference,
  inboxSummary,
  inboxTeam,
} from "~/server/service/dashboard-inbound-mail";

export const dynamic = "force-dynamic";

export default async function InboxMessage({
  params,
}: {
  params: Promise<{ domainId: string; messageId: string }>;
}) {
  const teamId = await inboxTeam();
  if (!teamId) redirect("/login");
  const reference = inboxMessageReference(await params);
  if (!reference) notFound();
  const message = await db.inboundMail.findFirst({
    where: { teamId, ...reference },
    select: inboxSummary,
  });
  if (!message) notFound();

  return (
    <section className="space-y-6">
      <Link className="text-sm underline underline-offset-4" href="/inbox">
        Back to inbox
      </Link>
      <H1>Received email</H1>
      <dl className="grid gap-4 rounded-lg border p-4">
        <div>
          <dt className="text-sm text-muted-foreground">Recipient</dt>
          <dd className="break-all">{message.recipient}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Received</dt>
          <dd>
            <time dateTime={message.receivedAt.toISOString()}>
              {message.receivedAt.toISOString().replace("T", " ").slice(0, 16)}{" "}
              UTC
            </time>
          </dd>
        </div>
      </dl>
      <Button asChild variant="outline">
        <a
          href={appPath(
            `/api/browser/inbox/${message.domainId}/${message.sesMessageId}`,
          )}
          download
        >
          Download email (.eml)
        </a>
      </Button>
    </section>
  );
}
