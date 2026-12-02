import { z } from "zod";
import { env } from "~/env";
import { getDomainIdentity } from "~/server/aws/ses";
import { createSecureHash, verifySecureHash } from "~/server/crypto";
import { db } from "~/server/db";
import { isSelfHosted } from "~/utils/common";

const settings = z.strictObject({
  teamName: z.string().trim().min(1).max(128),
  sender: z
    .string()
    .email()
    .max(254)
    .refine((value) => value === value.toLowerCase()),
  apiKey: z.string().regex(/^us_[A-Za-z0-9]{10}_[a-f0-9]{32}$/),
  configurationSet: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  eventTopicArn: z
    .string()
    .regex(/^arn:aws:sns:[a-z0-9-]+:[0-9]{12}:[A-Za-z0-9_-]+$/),
  callbackUrl: z
    .string()
    .url()
    .refine((value) => URL.parse(value)?.protocol === "https:"),
  sendingRate: z.number().int().min(1).max(50).default(1),
  inbound: z
    .strictObject({
      bucket: z.string().regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/),
      prefix: z.string().regex(/^(?:[A-Za-z0-9_-]{1,64}\/){1,3}$/),
    })
    .optional(),
});

export function readSelfHostedMailSettings(
  raw = env.SELF_HOSTED_MAIL_BOOTSTRAP,
) {
  if (!raw) return;
  try {
    const config = settings.safeParse(JSON.parse(raw));
    if (config.success) return config.data;
  } catch {
    // An invalid secret or document may include private values.
  }
  throw new Error("Invalid self-hosted mail bootstrap configuration");
}

export async function bootstrapSelfHostedMail(
  raw = env.SELF_HOSTED_MAIL_BOOTSTRAP,
  lookup = getDomainIdentity,
) {
  if (!raw) return;
  if (!isSelfHosted())
    throw new Error("Mail bootstrap is available for self-hosted deployments");
  const {
    teamName,
    sender,
    apiKey,
    configurationSet,
    eventTopicArn,
    callbackUrl,
    sendingRate,
  } = readSelfHostedMailSettings(raw)!;
  const domain = sender.split("@")[1];
  const region = env.AWS_DEFAULT_REGION;
  if (!domain || eventTopicArn.split(":")[3] !== region)
    throw new Error("Self-hosted mail event topic is in another region");

  return db.$transaction(
    async (tx) => {
      await tx.$executeRaw`select pg_advisory_xact_lock(53328, 1)`;
      const [domains, teams, keys, configSets] = await Promise.all([
        tx.domain.findMany({
          select: {
            id: true,
            name: true,
            region: true,
            teamId: true,
            externalSesIdentity: true,
          },
          take: 2,
        }),
        tx.team.findMany({ select: { id: true, name: true }, take: 2 }),
        tx.apiKey.findMany({ where: { permission: "SENDING" }, take: 2 }),
        tx.sesSetting.findMany({ take: 2 }),
      ]);
      const [, clientId, secret] = apiKey.split("_");
      if (!clientId || !secret)
        throw new Error("Invalid self-hosted mail bootstrap key");
      const [setting] = configSets;
      if (domains.length || teams.length || keys.length || configSets.length) {
        const [savedDomain] = domains;
        const [team] = teams;
        const [key] = keys;
        if (
          !team ||
          !savedDomain ||
          !key ||
          !setting ||
          domains.length !== 1 ||
          teams.length !== 1 ||
          keys.length !== 1 ||
          configSets.length !== 1 ||
          team.name !== teamName ||
          savedDomain.name !== domain ||
          savedDomain.region !== region ||
          savedDomain.teamId !== team.id ||
          !savedDomain.externalSesIdentity ||
          key.teamId !== team.id ||
          key.domainId !== savedDomain.id ||
          key.clientId !== clientId ||
          setting.region !== region ||
          setting.configGeneral !== configurationSet ||
          setting.topicArn !== eventTopicArn ||
          setting.callbackUrl !== callbackUrl ||
          setting.sesEmailRateLimit !== sendingRate ||
          !(await verifySecureHash(secret, key.tokenHash))
        )
          throw new Error(
            "Self-hosted mail setup is already bound to another configuration",
          );
        return;
      }

      const identity = await lookup(domain, region);
      if (
        identity.IdentityType !== "DOMAIN" ||
        !identity.VerifiedForSendingStatus ||
        identity.DkimAttributes?.Status !== "SUCCESS"
      )
        throw new Error(
          "Self-hosted mail sending identity is pending verification",
        );

      const team = await tx.team.create({
        data: { name: teamName, isVerified: true, freePlanAllowed: true },
      });
      const identityRow = await tx.domain.create({
        data: {
          name: domain,
          region,
          teamId: team.id,
          status: "SUCCESS",
          externalSesIdentity: true,
          publicKey: "",
          dkimStatus: "SUCCESS",
          dkimSelector: null,
        },
      });
      await tx.apiKey.create({
        data: {
          name: "Self-hosted mail sending",
          permission: "SENDING",
          teamId: team.id,
          domainId: identityRow.id,
          clientId,
          tokenHash: await createSecureHash(secret),
          partialToken: apiKey.slice(0, 6) + "..." + apiKey.slice(-3),
        },
      });
      await tx.sesSetting.create({
        data: {
          region,
          idPrefix: "bootstrap",
          topic: eventTopicArn.split(":").at(-1)!,
          topicArn: eventTopicArn,
          callbackUrl,
          configGeneral: configurationSet,
          sesEmailRateLimit: sendingRate,
        },
      });
    },
    { timeout: 10_000 },
  );
}
