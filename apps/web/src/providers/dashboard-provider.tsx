"use client";

import { useSession } from "next-auth/react";
import { FullScreenLoading } from "~/components/FullScreenLoading";
import { AddSesSettings } from "~/components/settings/AddSesSettings";
import CreateTeam from "~/components/team/CreateTeam";
import { env } from "~/env";
import { api } from "~/trpc/react";
import { TeamProvider } from "./team-context";
import { Button } from "@usesend/ui/src/button";

export const DashboardProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const { data: session } = useSession();
  const { data: teams, status, refetch } = api.team.getTeams.useQuery();
  const { data: settings, status: settingsStatus } =
    api.admin.getSesSettings.useQuery(undefined, {
      enabled: session?.user.isAdmin,
    });

  if (
    status === "pending" ||
    (settingsStatus === "pending" &&
      !env.NEXT_PUBLIC_IS_CLOUD &&
      session?.user.isAdmin)
  ) {
    return <FullScreenLoading />;
  }

  if (settings?.length === 0 && session?.user.isAdmin) {
    return <AddSesSettings />;
  }

  if (session?.schoolDashboardOrigin && (status === "error" || !teams?.length)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3">
        <p role="alert">Couldn’t load the school email dashboard.</p>
        <Button variant="outline" onClick={() => void refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  if (!teams || teams.length === 0) {
    return <CreateTeam />;
  }

  return <TeamProvider>{children}</TeamProvider>;
};
