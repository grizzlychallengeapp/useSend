import { ImageResponse } from "next/og";
import { env } from "~/env";
import { getServerAuthSession } from "~/server/auth";

export async function GET() {
  if (!env.USESEND_TRUSTED_DASHBOARD)
    return new Response(null, { status: 404 });
  const session = await getServerAuthSession();
  if (!session?.schoolDashboardName) return new Response(null, { status: 401 });
  const initials = session.schoolDashboardName
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toUpperCase();
  return new ImageResponse(
    <div
      style={{
        alignItems: "center",
        background: "#21483d",
        borderRadius: 7,
        color: "#ffffff",
        display: "flex",
        fontSize: 15,
        fontWeight: 700,
        height: "100%",
        justifyContent: "center",
        width: "100%",
      }}
    >
      {initials}
    </div>,
    { width: 32, height: 32 },
  );
}
