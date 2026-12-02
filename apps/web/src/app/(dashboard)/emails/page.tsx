"use client";

import EmailList from "./email-list";
import { H1 } from "@usesend/ui";
import { useSession } from "next-auth/react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@usesend/ui/src/tabs";
import ReceivedEmailList from "./received-email-list";

export default function EmailsPage() {
  const { data: session } = useSession();
  return (
    <div>
      <div className="flex justify-between items-center">
        <H1>Emails</H1>
      </div>
      {session?.schoolDashboardOrigin ? (
        <Tabs defaultValue="sent" className="mt-6">
          <TabsList aria-label="Mail folders">
            <TabsTrigger value="sent">Sent</TabsTrigger>
            <TabsTrigger value="received">Received</TabsTrigger>
          </TabsList>
          <TabsContent value="sent">
            <EmailList />
          </TabsContent>
          <TabsContent value="received">
            <ReceivedEmailList />
          </TabsContent>
        </Tabs>
      ) : (
        <EmailList />
      )}
    </div>
  );
}
