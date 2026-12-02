import { afterAll, describe, expect, it, vi } from "vitest";
import { env } from "~/env";
import { db } from "~/server/db";
import { getTeamAndApiKey } from "~/server/service/api-service";
import { bootstrapSelfHostedMail } from "~/server/service/self-hosted-mail-bootstrap";

vi.mock("~/utils/common", async (original) => ({
  ...(await original<typeof import("~/utils/common")>()),
  isSelfHosted: () => true,
}));

const fixture = {
  teamName: "Fixture mail",
  sender: "mail@tenant.example.test",
  apiKey: "us_Fixture012_" + "b".repeat(32),
  configurationSet: "tenant-fixture",
  eventTopicArn: `arn:aws:sns:${env.AWS_DEFAULT_REGION}:000000000000:tenant-fixture`,
  callbackUrl: "https://callback.example.test/api/ses_callback",
};
// eslint-disable-next-line turbo/no-undeclared-env-vars -- Requires a disposable database.
const fixtureOnly = process.env.RUN_SELF_HOSTED_MAIL_INTEGRATION === "true";

(fixtureOnly ? describe : describe.skip)(
  "standalone self-hosted mail setup",
  () => {
    afterAll(() => db.$disconnect());

    it("adopts one verified sender and its credentials after migration, then verifies retries", async () => {
      const lookup = vi.fn().mockResolvedValue({
        IdentityType: "DOMAIN",
        VerifiedForSendingStatus: true,
        DkimAttributes: { Status: "SUCCESS" },
      });
      const pending = vi.fn().mockResolvedValue({ IdentityType: "DOMAIN" });
      await expect(
        bootstrapSelfHostedMail(JSON.stringify(fixture), pending),
      ).rejects.toThrow("pending verification");
      expect(await db.team.count()).toBe(0);
      await bootstrapSelfHostedMail(JSON.stringify(fixture), lookup);
      await bootstrapSelfHostedMail(JSON.stringify(fixture), lookup);
      expect(lookup).toHaveBeenCalledTimes(1);
      expect(await db.team.count()).toBe(1);
      expect(
        await db.sesSetting.findUnique({
          where: { region: env.AWS_DEFAULT_REGION },
        }),
      ).toMatchObject({
        configGeneral: fixture.configurationSet,
        topicArn: fixture.eventTopicArn,
        sesEmailRateLimit: 1,
      });
      const bound = await getTeamAndApiKey(fixture.apiKey);
      expect(bound?.team?.name).toBe(fixture.teamName);
      expect(bound?.apiKey).toMatchObject({
        permission: "SENDING",
        domain: { name: "tenant.example.test" },
      });
      await expect(
        bootstrapSelfHostedMail(
          JSON.stringify({ ...fixture, sender: "mail@peer.example.test" }),
          lookup,
        ),
      ).rejects.toThrow("another configuration");
      expect(await db.domain.count()).toBe(1);
    });
  },
);
