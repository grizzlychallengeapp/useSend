import { H1 } from "@usesend/ui";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "~/server/db";
import {
  inboxSummary,
  inboxTeam,
} from "~/server/service/dashboard-inbound-mail";

export const dynamic = "force-dynamic";

export default async function InboxPage() {
  const teamId = await inboxTeam();
  if (!teamId) redirect("/login");
  const messages = await db.inboundMail.findMany({
    where: { teamId },
    select: inboxSummary,
    orderBy: [{ receivedAt: "desc" }, { sesMessageId: "asc" }],
    take: 100,
  });

  return (
    <section className="space-y-6">
      <H1>Inbox</H1>
      {messages.length === 0 ? (
        <p className="text-muted-foreground">No emails received yet.</p>
      ) : (
        <ul aria-label="Received emails" className="divide-y rounded-lg border">
          {messages.map((message) => (
            <li key={`${message.domainId}:${message.sesMessageId}`}>
              <Link
                className="flex flex-col gap-1 px-4 py-3 hover:bg-muted focus-visible:outline focus-visible:outline-2 md:flex-row md:items-center md:justify-between"
                href={`/inbox/${message.domainId}/${message.sesMessageId}`}
              >
                <span className="break-all text-sm font-medium">
                  {message.recipient}
                </span>
                <time
                  className="text-sm text-muted-foreground"
                  dateTime={message.receivedAt.toISOString()}
                >
                  {message.receivedAt
                    .toISOString()
                    .replace("T", " ")
                    .slice(0, 16)}{" "}
                  UTC
                </time>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
