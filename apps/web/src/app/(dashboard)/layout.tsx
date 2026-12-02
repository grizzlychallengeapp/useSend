import { DashboardProvider } from "~/providers/dashboard-provider";
import { NextAuthProvider } from "~/providers/next-auth";
import { DashboardLayout } from "./dasboard-layout";
import { env } from "~/env";
import { getServerAuthSession } from "~/server/auth";

export const dynamic = "force-dynamic";

export default async function AuthenticatedDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = env.USESEND_TRUSTED_DASHBOARD
    ? await getServerAuthSession()
    : undefined;
  return (
    <NextAuthProvider session={session}>
      <DashboardProvider>
        <DashboardLayout>{children}</DashboardLayout>
      </DashboardProvider>
    </NextAuthProvider>
  );
}
