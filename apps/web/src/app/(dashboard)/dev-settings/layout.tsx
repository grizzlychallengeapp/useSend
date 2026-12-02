"use client";

import { H1 } from "@usesend/ui";
import { useSession } from "next-auth/react";
import { notFound } from "next/navigation";
import { SettingsNavButton } from "./settings-nav-button";

export const dynamic = "force-static";

export default function ApiKeysPage({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session } = useSession();
  if (session?.schoolDashboardOrigin) notFound();
  return (
    <div>
      <H1>Developer Settings</H1>
      <div className="flex gap-4 mt-4">
        <SettingsNavButton href="/dev-settings">API Keys</SettingsNavButton>
        <SettingsNavButton href="/dev-settings/smtp">SMTP</SettingsNavButton>
      </div>
      <div className="mt-8">{children}</div>
    </div>
  );
}
