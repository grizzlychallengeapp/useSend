import { db } from "~/server/db";
import { getServerAuthSession } from "~/server/auth";

export async function inboxTeam() {
  const session = await getServerAuthSession();
  if (!session || session.user.isWaitlisted) return;
  const membership = await db.teamUser.findFirst({
    where: { userId: session.user.id },
    select: { teamId: true },
  });
  return membership?.teamId;
}

export function inboxMessageReference(params: {
  domainId: string;
  messageId: string;
}) {
  if (
    !/^[1-9][0-9]{0,8}$/.test(params.domainId) ||
    !/^[A-Za-z0-9_-]{1,128}$/.test(params.messageId)
  )
    return;
  return { domainId: Number(params.domainId), sesMessageId: params.messageId };
}

export const inboxSummary = {
  domainId: true,
  sesMessageId: true,
  recipient: true,
  receivedAt: true,
} as const;
