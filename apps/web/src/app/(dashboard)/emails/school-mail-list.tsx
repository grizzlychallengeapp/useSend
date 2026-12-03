"use client";

import { useEffect, useRef, useState } from "react";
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
import { EmailStatusBadge } from "./email-status-badge";
import { SchoolMailThread } from "./school-mail-thread";
import { SchoolMessageForm } from "./school-message-form";

const panelClass =
  "right-2 content-start w-[calc(100%-1rem)] overflow-y-auto p-4 sm:right-8 sm:max-w-2xl sm:p-6";
const threadPanelClass =
  "right-2 flex h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden p-0 sm:right-8 sm:h-[95dvh] sm:max-w-2xl";
const inboxColumns =
  "grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 @3xl:grid-cols-[12rem_minmax(0,1fr)_8rem] @3xl:gap-x-4";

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
  const [threadPanel, setThreadPanel] = useState<HTMLDivElement | null>(null);
  const threadOpen = Boolean(sentId || receivedId);
  const mail = api.schoolMailbox.list.useQuery({ folder, page });
  const compose = api.schoolMailbox.compose.useMutation({
    onSuccess() {
      setComposing(false);
      if (folder === "sent") setPage(1);
      void utils.schoolMailbox.list.invalidate();
    },
  });

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport || !threadPanel) return;
    const panel = threadPanel;

    const syncViewport = () => {
      // Mobile keyboards can resize the visible viewport without resizing dvh.
      const resized =
        Math.abs(viewport.scale - 1) < 0.01 &&
        window.innerHeight - viewport.height > 16;
      panel.style.height = resized
        ? `${Math.max(0, viewport.height - 16)}px`
        : "";
      panel.style.top = resized ? `${viewport.offsetTop + 8}px` : "";
      panel.style.marginTop = resized ? "0" : "";
      panel.style.bottom = resized ? "auto" : "";
      panel.style.setProperty(
        "--compact-editor-viewport-height",
        resized ? `${viewport.height}px` : "100dvh",
      );
    };

    syncViewport();
    viewport.addEventListener("resize", syncViewport);
    viewport.addEventListener("scroll", syncViewport);
    return () => {
      viewport.removeEventListener("resize", syncViewport);
      viewport.removeEventListener("scroll", syncViewport);
    };
  }, [threadPanel]);

  const mailList = (
    <div className="space-y-4">
      <div className="@container overflow-hidden rounded-xl border shadow">
        <Table
          className="table-fixed"
          aria-label={folder === "inbox" ? "Inbox emails" : "Sent emails"}
        >
          <TableHeader
            className={
              folder === "inbox" ? "hidden @3xl:table-header-group" : undefined
            }
          >
            <TableRow className="bg-muted">
              {folder === "inbox" ? (
                <TableHead className="h-9 px-4">
                  <span className={inboxColumns}>
                    <span>People</span>
                    <span>Message</span>
                    <span className="text-right">Received</span>
                  </span>
                </TableHead>
              ) : (
                <>
                  <TableHead>Message</TableHead>
                  <TableHead className="w-[6.5rem] sm:w-40">Status</TableHead>
                  <TableHead className="w-20 text-right sm:w-40">
                    Date
                  </TableHead>
                </>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {mail.isPending || mail.isError || !mail.data.messages.length ? (
              <TableRow>
                <TableCell
                  colSpan={folder === "inbox" ? 1 : 3}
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
              mail.data.messages.map((message) => {
                const received = message.direction === "received";
                const unread = received && message.unread;
                const participants = received
                  ? message.participants.join(", ")
                  : "";
                const compactParticipants =
                  received && message.participants.length > 1
                    ? message.participants
                        .map((name) => name.split(/[\s@]+/, 1)[0])
                        .join(", ")
                    : participants;
                return (
                  <TableRow
                    key={message.direction + ":" + message.id}
                    title={received ? participants : undefined}
                    className={
                      unread
                        ? "relative bg-white hover:bg-white/80 dark:bg-muted/40 dark:hover:bg-muted/60"
                        : "relative hover:bg-muted/40"
                    }
                  >
                    <TableCell className="p-0">
                      <button
                        type="button"
                        className={`block w-full cursor-pointer text-left after:absolute after:inset-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2 ${received ? "px-3 py-2.5 @3xl:px-4" : "px-4 py-3"}`}
                        onClick={(event) => {
                          opener.current = event.currentTarget;
                          if (message.direction === "received")
                            setReceivedId(message.id);
                          else setSentId(message.id);
                        }}
                      >
                        {received ? (
                          <span className={`${inboxColumns} gap-y-0.5`}>
                            <span className="col-start-1 row-start-1 flex min-w-0 items-baseline gap-2">
                              <span
                                className={
                                  unread ? "truncate font-semibold" : "truncate"
                                }
                              >
                                <span className="sr-only">{participants}</span>
                                <span aria-hidden="true">
                                  {compactParticipants}
                                </span>
                              </span>
                              {message.messageCount > 1 && (
                                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                                  {message.messageCount}
                                  <span className="sr-only"> messages</span>
                                </span>
                              )}
                            </span>
                            <span className="col-span-2 col-start-1 row-start-2 truncate @3xl:col-span-1 @3xl:col-start-2 @3xl:row-start-1">
                              {unread && (
                                <span className="sr-only">Unread </span>
                              )}
                              <span
                                className={`block truncate @3xl:inline ${unread ? "font-semibold" : ""}`}
                              >
                                {message.subject}
                              </span>
                              {message.preview && (
                                <span className="block truncate text-muted-foreground @3xl:inline">
                                  <span className="hidden @3xl:inline">
                                    {" — "}
                                  </span>
                                  {message.preview}
                                </span>
                              )}
                            </span>
                            <time
                              dateTime={message.date.toISOString()}
                              className="col-start-2 row-start-1 whitespace-nowrap text-right text-xs tabular-nums text-muted-foreground @3xl:col-start-3"
                            >
                              {formatDate(message.date, "MMM d, h:mm a")}
                            </time>
                          </span>
                        ) : (
                          <span className="block">
                            <span className="block truncate font-medium">
                              {message.subject}
                            </span>
                            <span className="mt-1 block truncate text-xs text-muted-foreground">
                              To {message.to.join(", ")}
                            </span>
                          </span>
                        )}
                      </button>
                    </TableCell>
                    {!received && (
                      <>
                        <TableCell className="px-2 sm:px-4">
                          <div className="whitespace-nowrap [&>div]:w-fit [&>div]:px-1.5">
                            <EmailStatusBadge status={message.status} />
                          </div>
                        </TableCell>
                        <TableCell className="px-2 text-right text-xs text-muted-foreground sm:px-4">
                          <time dateTime={message.date.toISOString()}>
                            {formatDate(message.date, "MMM d")}
                            <span className="hidden whitespace-nowrap sm:inline">
                              , {formatDate(message.date, "h:mm a")}
                            </span>
                          </time>
                        </TableCell>
                      </>
                    )}
                  </TableRow>
                );
              })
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
    <div data-full-width className="space-y-6">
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
        open={threadOpen}
        onOpenChange={(open) => {
          if (!open) {
            setSentId(null);
            setReceivedId(null);
          }
        }}
      >
        <SheetContent
          ref={setThreadPanel}
          className={threadPanelClass}
          onCloseAutoFocus={(event) => {
            if (opener.current) {
              event.preventDefault();
              opener.current.focus();
            }
          }}
        >
          {receivedId ? (
            <SchoolMailThread
              key={"received:" + receivedId}
              id={receivedId}
              direction="received"
            />
          ) : sentId ? (
            <SchoolMailThread
              key={"outgoing:" + sentId}
              id={sentId}
              direction="outgoing"
            />
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}
