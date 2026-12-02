"use client";

import { useState } from "react";
import { formatDate } from "date-fns";
import { Reply, SendHorizonal } from "lucide-react";
import { Button } from "@usesend/ui/src/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@usesend/ui/src/sheet";
import { Textarea } from "@usesend/ui/src/textarea";
import { api } from "~/trpc/react";

export default function ReceivedEmailList() {
  const [page, setPage] = useState(1);
  const [opened, setOpened] = useState<string | null>(null);
  const received = api.inbound.list.useQuery({ page });

  return (
    <div className="mt-5 space-y-3">
      <div className="overflow-hidden rounded-xl border shadow">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 bg-muted px-5 py-3 text-sm font-medium text-muted-foreground">
          <span>Message</span>
          <span>Received</span>
        </div>
        {received.isPending ? (
          <p className="p-8 text-center" role="status">
            Loading received emails…
          </p>
        ) : received.isError ? (
          <div className="space-y-2 p-8 text-center">
            <p role="alert">Couldn’t load received emails.</p>
            <Button variant="outline" onClick={() => void received.refetch()}>
              Retry
            </Button>
          </div>
        ) : received.data.messages.length ? (
          <ul className="divide-y">
            {received.data.messages.map((message) => (
              <li key={message.id}>
                <button
                  type="button"
                  className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-4 px-5 py-4 text-left hover:bg-muted/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2"
                  onClick={() => setOpened(message.id)}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">
                      {message.subject}
                    </span>
                    <span className="mt-1 block truncate text-sm text-muted-foreground">
                      {message.fromName || message.from || "Unknown sender"}
                    </span>
                  </span>
                  <time
                    className="text-sm text-muted-foreground"
                    dateTime={message.receivedAt.toISOString()}
                  >
                    {formatDate(message.receivedAt, "MMM do, h:mm a")}
                  </time>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-8 text-center text-sm text-muted-foreground">
            No received emails.
          </p>
        )}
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
          disabled={!received.data?.hasNext || page >= 1000}
          size="sm"
          onClick={() => setPage(page + 1)}
        >
          Next
        </Button>
      </div>
      <Sheet
        open={opened !== null}
        onOpenChange={(open) => !open && setOpened(null)}
      >
        <SheetContent className="overflow-y-auto sm:max-w-xl">
          {opened && <ReceivedEmail key={opened} id={opened} />}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function ReceivedEmail({ id }: { id: string }) {
  const message = api.inbound.message.useQuery(id);
  const [composing, setComposing] = useState(false);
  const [text, setText] = useState("");
  const [requestId, setRequestId] = useState<string>();
  const [queued, setQueued] = useState(false);
  const reply = api.inbound.reply.useMutation({
    onSuccess() {
      setComposing(false);
      setQueued(true);
      setText("");
      setRequestId(undefined);
    },
  });

  return (
    <>
      <SheetHeader className="text-left">
        <SheetTitle>{message.data?.subject ?? "Received email"}</SheetTitle>
        <SheetDescription>
          {message.data
            ? formatDate(message.data.receivedAt, "MMMM do, yyyy 'at' h:mm a")
            : "Read this message and reply from the school address."}
        </SheetDescription>
      </SheetHeader>
      {message.isPending ? (
        <p className="mt-6" role="status">
          Loading message…
        </p>
      ) : message.isError ? (
        <p className="mt-6" role="alert">
          Couldn’t load this message.
        </p>
      ) : (
        <div className="mt-6 space-y-5">
          <div className="text-sm">
            <span className="font-medium">From</span>{" "}
            {message.data.fromName && <span>{message.data.fromName} </span>}
            <span className="text-muted-foreground">
              {message.data.from ?? "Unknown sender"}
            </span>
          </div>
          <div className="whitespace-pre-wrap break-words rounded-lg border bg-muted/30 p-4 text-sm leading-relaxed">
            {message.data.text || "No readable message body."}
          </div>
          {queued && (
            <p role="status" className="text-sm font-medium">
              Reply queued. You can track it in Sent.
            </p>
          )}
          {composing ? (
            <form
              className="space-y-4 rounded-lg border p-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (!text.trim() || reply.isPending) return;
                const key = requestId ?? crypto.randomUUID();
                setRequestId(key);
                reply.mutate({ messageId: id, requestId: key, text });
              }}
            >
              <div className="space-y-2 text-sm">
                <p>
                  <span className="font-medium">From</span>{" "}
                  {message.data.schoolAddress}
                </p>
                <p>
                  <span className="font-medium">To</span> {message.data.replyTo}
                </p>
                <p>
                  <span className="font-medium">Subject</span>{" "}
                  {message.data.replySubject}
                </p>
              </div>
              <div className="space-y-2">
                <label htmlFor="inbound-reply" className="text-sm font-medium">
                  Your reply
                </label>
                <Textarea
                  id="inbound-reply"
                  value={text}
                  maxLength={20_000}
                  rows={5}
                  disabled={reply.isPending}
                  onChange={(event) => {
                    setRequestId(undefined);
                    setText(event.target.value);
                  }}
                />
              </div>
              {reply.isError && (
                <p className="text-sm text-destructive" role="alert">
                  Couldn’t queue the reply. Try again.
                </p>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={reply.isPending}
                  onClick={() => setComposing(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={reply.isPending || !text.trim()}
                >
                  <SendHorizonal className="mr-2 h-4 w-4" />
                  {reply.isPending ? "Queuing…" : "Send reply"}
                </Button>
              </div>
            </form>
          ) : message.data.replyTo ? (
            <Button
              onClick={() => {
                setQueued(false);
                setComposing(true);
              }}
            >
              <Reply className="mr-2 h-4 w-4" /> Reply
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">
              This message has no single reply address.
            </p>
          )}
        </div>
      )}
    </>
  );
}
