import { notFound } from "next/navigation";
import { env } from "~/env";

export default function WebhooksLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (env.USESEND_TRUSTED_DASHBOARD) notFound();
  return children;
}
