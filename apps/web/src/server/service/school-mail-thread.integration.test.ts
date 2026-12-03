import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { db } from "~/server/db";
import { createTeam } from "~/test/factories/core";
import { inboundThreadKeys } from "./mail-thread-keys";
import { readSchoolMailThread } from "./school-mail-thread";

// eslint-disable-next-line turbo/no-undeclared-env-vars -- Requires an integration database.
it.skipIf(process.env.RUN_INTEGRATION !== "true")(
  "joins received and outgoing mail by reply headers within the same school mailbox",
  async () => {
    const team = await createTeam();
    const peer = await createTeam();
    const tag = randomUUID();
    const rootId = `root-${tag}`;
    const followUpId = `follow-up-${tag}`;
    const sesId = `sent-${tag}`;
    const subject = "Volunteer arrivals";

    async function mailbox(teamId: number, name: string) {
      const domain = await db.domain.create({
        data: { name, teamId, publicKey: "" },
      });
      return { teamId, domainId: domain.id, recipient: `hello@${name}` };
    }

    try {
      const own = await mailbox(team.id, `${tag}.example.test`);
      const other = await mailbox(peer.id, `peer-${tag}.example.test`);
      const mime = Buffer.from(
        `From: sender@example.test\r\nSubject: ${subject}\r\nMessage-ID: <${rootId}@example.test>\r\n\r\nWhen do we arrive?`,
      );
      await db.inboundMail.createMany({
        data: [
          { ...own, sesMessageId: rootId, mime, receivedAt: new Date(0) },
          { ...other, sesMessageId: rootId, mime, receivedAt: new Date(0) },
          {
            ...own,
            sesMessageId: "unrelated",
            mime: Buffer.from(`Subject: ${subject}\r\n\r\nUnrelated.`),
          },
        ],
      });
      const reply = await db.email.create({
        data: {
          teamId: own.teamId,
          domainId: own.domainId,
          inboundReplyToId: rootId,
          from: own.recipient,
          to: ["sender@example.test"],
          subject: `Re: ${subject}`,
          text: "Please arrive at 8:30.",
          createdAt: new Date(1),
        },
      });
      const initial = await readSchoolMailThread(own, "received", rootId);
      expect(initial?.map(({ id }) => id)).toEqual([rootId, reply.id]);
      expect(initial?.at(-1)).toMatchObject({ status: "sending" });

      await db.email.update({
        where: { id: reply.id },
        data: { sesEmailId: sesId },
      });
      const followUp = Buffer.from(
        `From: sender@example.test\r\nSubject: Re: ${subject}\r\nIn-Reply-To: <${sesId}@us-west-2.amazonses.com>\r\n\r\nSee you there.`,
      );
      await db.inboundMail.create({
        data: {
          ...own,
          sesMessageId: followUpId,
          receivedAt: new Date(2),
          mime: followUp,
          threadKeys: inboundThreadKeys(followUpId, followUp),
        },
      });
      const conversation = await readSchoolMailThread(
        own,
        "outgoing",
        reply.id,
      );
      expect(conversation?.map(({ id }) => id)).toEqual([
        rootId,
        reply.id,
        followUpId,
      ]);
      expect(conversation?.[1]).toMatchObject({ status: "sent" });
      expect(
        await readSchoolMailThread(other, "outgoing", reply.id),
      ).toBeNull();
      expect(
        (await readSchoolMailThread(other, "received", rootId))?.map(
          ({ id }) => id,
        ),
      ).toEqual([rootId]);
    } finally {
      await db.team.deleteMany({ where: { id: { in: [team.id, peer.id] } } });
    }
  },
);
