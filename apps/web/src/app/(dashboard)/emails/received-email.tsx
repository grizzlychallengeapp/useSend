"use client";

import { useState } from "react";
import { formatDate } from "date-fns";
import { Reply } from "lucide-react";
import { Button } from "@usesend/ui/src/button";
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@usesend/ui/src/sheet";
import { api } from "~/trpc/react";
import { SchoolMessageForm } from "./school-message-form";

export function ReceivedEmail({ id }: { id: string }) {
  const utils = api.useUtils();
  const message = api.schoolMailbox.message.useQuery(id);
  const [composing, setComposing] = useState(false);
  const reply = api.schoolMailbox.reply.useMutation({
    onSuccess() {
      setComposing(false);
      void utils.schoolMailbox.list.invalidate();
    },
  });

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
          {reply.isSuccess && (
            <p role="status" className="text-sm font-medium">
              Reply queued. You can track it in Emails.
            </p>
          )}
          {message.data.replyTo ? (
            composing ? (
              <div className="rounded-lg border p-3 sm:p-4">
                <SchoolMessageForm
                  from={message.data.schoolAddress}
                  reply={{
                    to: message.data.replyTo,
                    subject: message.data.replySubject,
                  }}
                  sending={reply.isPending}
                  failed={reply.isError}
                  onCancel={() => setComposing(false)}
                  onSend={({ requestId, text, content }) =>
                    reply.mutate({ messageId: id, requestId, text, content })
                  }
                />
              </div>
            ) : (
              <Button
                onClick={() => {
                  reply.reset();
                  setComposing(true);
                }}
              >
                <Reply className="mr-2 size-4" /> Reply
              </Button>
            )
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
