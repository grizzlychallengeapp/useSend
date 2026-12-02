"use client";

import { useRef, useState } from "react";
import { formatDate } from "date-fns";
import { SquarePen } from "lucide-react";
import { H1 } from "@usesend/ui";
import { Button } from "@usesend/ui/src/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@usesend/ui/src/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@usesend/ui/src/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@usesend/ui/src/tabs";
import { useUrlState } from "~/hooks/useUrlState";
import { api } from "~/trpc/react";
import EmailDetails from "./email-details";
import { EmailStatusBadge } from "./email-status-badge";
import { ReceivedEmail } from "./received-email";
import { SchoolMessageForm } from "./school-message-form";

const panelClass =
  "right-2 content-start w-[calc(100%-1rem)] overflow-y-auto p-4 sm:right-8 sm:max-w-2xl sm:p-6";

const mailFolders = [
  { value: "inbox", label: "Inbox" },
  { value: "sent", label: "Sent" },
] as const;
type Folder = (typeof mailFolders)[number]["value"];

export function SchoolMailList() {
  const utils = api.useUtils();
  const [page, setPage] = useState(1);
  const [sentId, setSentId] = useUrlState("emailId");
  const [receivedId, setReceivedId] = useUrlState("receivedId");
  const [folder, setFolder] = useState<Folder>(
    sentId && !receivedId ? "sent" : "inbox",
  );
  const [composing, setComposing] = useState(false);
  const opener = useRef<HTMLButtonElement | null>(null);
  const mail = api.schoolMailbox.list.useQuery({ folder, page });
  const compose = api.schoolMailbox.compose.useMutation({
    onSuccess() {
      setComposing(false);
      if (folder === "sent") setPage(1);
      void utils.schoolMailbox.list.invalidate();
    },
  });

  const mailList = (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-xl border shadow">
        <Table
          className="table-fixed"
          aria-label={folder === "inbox" ? "Inbox emails" : "Sent emails"}
        >
          <TableHeader>
            <TableRow className="bg-muted">
              <TableHead>Message</TableHead>
              {folder === "sent" && (
                <TableHead className="w-[6.5rem] sm:w-40">Status</TableHead>
              )}
              <TableHead className="w-20 text-right sm:w-40">
                {folder === "inbox" ? "Received" : "Date"}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {mail.isPending || mail.isError || !mail.data.messages.length ? (
              <TableRow>
                <TableCell
                  colSpan={folder === "inbox" ? 2 : 3}
                  className="p-8 text-center"
                >
                  {mail.isPending ? (
                    <p role="status">Loading emails…</p>
                  ) : mail.isError ? (
                    <div className="space-y-2">
                      <p role="alert">Couldn’t load emails.</p>
                      <Button
                        variant="outline"
                        onClick={() => void mail.refetch()}
                      >
                        Retry
                      </Button>
                    </div>
                  ) : (
                    <p className="text-muted-foreground">
                      {folder === "inbox"
                        ? "No received emails."
                        : "No sent emails."}
                    </p>
                  )}
                </TableCell>
              </TableRow>
            ) : (
              mail.data.messages.map((message) => (
                <TableRow
                  key={message.direction + ":" + message.id}
                  className="hover:bg-muted/40"
                >
                  <TableCell className="p-0">
                    <button
                      type="button"
                      className="block w-full px-4 py-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2"
                      onClick={(event) => {
                        opener.current = event.currentTarget;
                        if (message.direction === "received")
                          setReceivedId(message.id);
                        else setSentId(message.id);
                      }}
                    >
                      <span className="block truncate font-medium">
                        {message.subject}
                      </span>
                      <span className="mt-1 block truncate text-xs text-muted-foreground">
                        {message.direction === "received"
                          ? "From " +
                            (message.fromName ||
                              message.from ||
                              "Unknown sender")
                          : "To " + message.to.join(", ")}
                      </span>
                    </button>
                  </TableCell>
                  {message.direction === "outgoing" && (
                    <TableCell className="px-2 sm:px-4">
                      <div className="whitespace-nowrap [&>div]:w-fit [&>div]:px-1.5">
                        <EmailStatusBadge status={message.status} />
                      </div>
                    </TableCell>
                  )}
                  <TableCell className="px-2 text-right text-xs text-muted-foreground sm:px-4">
                    <time dateTime={message.date.toISOString()}>
                      {formatDate(message.date, "MMM d")}
                      <span className="hidden whitespace-nowrap sm:inline">
                        , {formatDate(message.date, "h:mm a")}
                      </span>
                    </time>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      <div className="flex justify-end gap-2">
        <Button
          disabled={page === 1}
          size="sm"
          onClick={() => setPage(page - 1)}
        >
          Previous
        </Button>
        <Button
          disabled={!mail.data?.hasNext || page >= 1000}
          size="sm"
          onClick={() => setPage(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <H1>Emails</H1>
        <Sheet
          open={composing}
          onOpenChange={(open) => {
            if (compose.isPending) return;
            if (open) compose.reset();
            setComposing(open);
          }}
        >
          <SheetTrigger asChild>
            <Button disabled={!mail.data?.sender}>
              <SquarePen className="mr-2 size-4" aria-hidden="true" /> Compose
            </Button>
          </SheetTrigger>
          <SheetContent className={panelClass}>
            <SheetHeader className="pr-6 text-left">
              <SheetTitle>New email</SheetTitle>
              <SheetDescription className="sr-only">
                Send from the school address.
              </SheetDescription>
            </SheetHeader>
            {mail.data?.sender && (
              <SchoolMessageForm
                from={mail.data.sender}
                sending={compose.isPending}
                failed={compose.isError}
                onCancel={() => setComposing(false)}
                onSend={(draft) => compose.mutate(draft)}
              />
            )}
          </SheetContent>
        </Sheet>
      </div>

      {compose.isSuccess && (
        <p role="status" className="text-sm font-medium">
          Email queued.
        </p>
      )}

      <Tabs
        value={folder}
        onValueChange={(value) => {
          if (value === "inbox" || value === "sent") {
            setFolder(value);
            setPage(1);
          }
        }}
      >
        <TabsList aria-label="Mail folders">
          {mailFolders.map(({ value, label }) => (
            <TabsTrigger key={value} value={value}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        {mailFolders.map(({ value }) => (
          <TabsContent key={value} value={value}>
            {folder === value && mailList}
          </TabsContent>
        ))}
      </Tabs>

      <Sheet
        open={Boolean(sentId || receivedId)}
        onOpenChange={(open) => {
          if (!open) {
            setSentId(null);
            setReceivedId(null);
          }
        }}
      >
        <SheetContent
          className={panelClass}
          onCloseAutoFocus={(event) => {
            if (opener.current) {
              event.preventDefault();
              opener.current.focus();
            }
          }}
        >
          {receivedId ? (
            <ReceivedEmail key={receivedId} id={receivedId} />
          ) : sentId ? (
            <>
              <SheetTitle className="sr-only">Email Details</SheetTitle>
              <SheetDescription className="sr-only">
                Detailed view of the selected email.
              </SheetDescription>
              <EmailDetails key={sentId} emailId={sentId} />
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}
