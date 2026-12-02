"use client";

import { H1 } from "@usesend/ui";
import { useSession } from "next-auth/react";
import EmailList from "./email-list";
import { SchoolMailList } from "./school-mail-list";

export default function EmailsPage() {
  const { data: session, status } = useSession();
  if (session?.schoolDashboardOrigin) return <SchoolMailList />;

  return (
    <div>
      <H1>Emails</H1>
      {status !== "loading" && <EmailList />}
    </div>
  );
}
