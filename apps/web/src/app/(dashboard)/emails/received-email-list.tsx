"use client";

import { useRef, useState } from "react";
import { formatDate } from "date-fns";
import { Reply, SendHorizonal } from "lucide-react";
import { Button } from "@usesend/ui/src/button";
import { Editor, type EditorProps } from "@usesend/email-editor";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@usesend/ui/src/sheet";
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
        <SheetContent className="right-2 content-start w-[calc(100%-1rem)] overflow-y-auto p-4 sm:right-8 sm:max-w-2xl sm:p-6">
          {opened && <ReceivedEmail key={opened} id={opened} />}
        </SheetContent>
      </Sheet>
    </div>
  );
}

type ReplyDraft = { text: string; content: EditorProps["initialContent"] };

function ReceivedEmail({ id }: { id: string }) {
  const message = api.inbound.message.useQuery(id);
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState<ReplyDraft>();
  const requestId = useRef<string | undefined>(undefined);
  const [queued, setQueued] = useState(false);
  const reply = api.inbound.reply.useMutation({
    onSuccess() {
      setComposing(false);
      setQueued(true);
      setDraft(undefined);
      requestId.current = undefined;
    },
  });
  const content = draft ? JSON.stringify(draft.content) : "";
  const tooLong =
    (draft?.text.length ?? 0) > 20_000 || content.length > 100_000;

  return (
    <>
      <SheetHeader className="space-y-1 pr-6 text-left">
        <SheetTitle className="break-words">
          {message.data?.subject ?? "Received email"}
        </SheetTitle>
        <SheetDescription>
          {message.data
            ? formatDate(message.data.receivedAt, "MMMM do, yyyy 'at' h:mm a")
            : "Read this message and reply from the school address."}
        </SheetDescription>
      </SheetHeader>
      {message.isPending ? (
        <p role="status">Loading message…</p>
      ) : message.isError ? (
        <p role="alert">Couldn’t load this message.</p>
      ) : (
        <div className="min-w-0 space-y-4">
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 text-sm">
            <dt className="font-medium">From</dt>
            <dd className="break-words">
              {message.data.fromName && <span>{message.data.fromName} </span>}
              <span className="text-muted-foreground">
                {message.data.from ?? "Unknown sender"}
              </span>
            </dd>
          </dl>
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
              className="space-y-3 rounded-lg border p-3 sm:p-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (!draft?.text.trim() || tooLong || reply.isPending) return;
                requestId.current ??= crypto.randomUUID();
                reply.mutate({
                  messageId: id,
                  requestId: requestId.current,
                  text: draft.text,
                  content,
                });
              }}
            >
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 border-b pb-3 text-sm [&_dd]:break-words [&_dt]:font-medium">
                <dt>From</dt>
                <dd>{message.data.schoolAddress}</dd>
                <dt>To</dt>
                <dd>{message.data.replyTo}</dd>
                <dt>Subject</dt>
                <dd>{message.data.replySubject}</dd>
              </dl>
              <Editor
                initialContent={draft?.content}
                compact={{
                  label: "Your reply",
                  placeholder: "Write your reply…",
                  readOnly: reply.isPending,
                }}
                onUpdate={(editor) => {
                  requestId.current = undefined;
                  setDraft({
                    text: editor.getText(),
                    content: editor.getJSON(),
                  });
                }}
              />
              {tooLong && (
                <p className="text-sm text-destructive" role="alert">
                  Shorten your reply before sending.
                </p>
              )}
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
                  disabled={reply.isPending || tooLong || !draft?.text.trim()}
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
