# Create T3 App

This is a [T3 Stack](https://create.t3.gg/) project bootstrapped with `create-t3-app`.

## What's next? How do I make an app with this?

We try to keep this project as simple as possible, so you can start with just the scaffolding we set up for you, and add additional things later when they become necessary.

If you are not familiar with the different technologies used in this project, please refer to the respective docs. If you still are in the wind, please join our [Discord](https://t3.gg/discord) and ask for help.

- [Next.js](https://nextjs.org)
- [NextAuth.js](https://next-auth.js.org)
- [Prisma](https://prisma.io)
- [Drizzle](https://orm.drizzle.team)
- [Tailwind CSS](https://tailwindcss.com)
- [tRPC](https://trpc.io)

## Learn More

To learn more about the [T3 Stack](https://create.t3.gg/), take a look at the following resources:

- [Documentation](https://create.t3.gg/)
- [Learn the T3 Stack](https://create.t3.gg/en/faq#what-learning-resources-are-currently-available) — Check out these awesome tutorials

You can check out the [create-t3-app GitHub repository](https://github.com/t3-oss/create-t3-app) — your feedback and contributions are welcome!

## How do I deploy this?

Follow our deployment guides for [Vercel](https://create.t3.gg/en/deployment/vercel), [Netlify](https://create.t3.gg/en/deployment/netlify) and [Docker](https://create.t3.gg/en/deployment/docker) for more information.

## Self-hosted dashboard behind an authenticated proxy

Set `NEXT_PUBLIC_USESEND_BASE_PATH` at build time to mount useSend under a path. For the Docker build pass `USESEND_BASE_PATH` as a build argument. Leaving the path empty serves useSend at the root.

`USESEND_TRUSTED_DASHBOARD=true` is an opt-in mode for a private, single-team instance with `SELF_HOSTED_MAIL_BOOTSTRAP`. The proxy authenticates and authorizes every dashboard request before forwarding it over its private connection. It removes any inbound `X-Usesend-Dashboard-Assertion` header and signs a replacement using the bootstrap API key. The assertion has the form `base64url(payload).base64url(HMAC-SHA256(key, "usesend-trusted-dashboard/v1\\n" + encodedPayload))`. The payload is a JSON object with the HTTPS issuing `school` origin and an `expires` timestamp in epoch seconds, at most 15 seconds ahead. The assertion must stay on the private connection.

Trusted requests use a reserved team member. The browser uses the proxy's existing session, which keeps its credentials and personal identities outside of useSend. The instance retains its existing domain, API key, and inbound mail storage.

The proxy may add a base64url-encoded UTF-8 display name in `X-Usesend-Dashboard-Name` after stripping any client value for that header. The managed dashboard uses the label in its header and favicon. It uses complete JSON batches through the proxy and keeps integration and team management in the standalone dashboard.
