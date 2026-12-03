"use client";

import { useEffect, useRef, useState } from "react";
import { Reply } from "lucide-react";
import { Button } from "@usesend/ui/src/button";
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@usesend/ui/src/sheet";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/server/api/root";
import { api } from "~/trpc/react";
import { ConversationMessage } from "./conversation-message";
import { SchoolMessageForm } from "./school-message-form";

export type ThreadMessage =
  inferRouterOutputs<AppRouter>["schoolMailbox"]["thread"]["messages"][number];
type Direction = ThreadMessage["direction"];

export function SchoolMailThread({
  id,
  direction,
}: {
  id: string;
  direction: Direction;
}) {
  const utils = api.useUtils();
  const input = { id, direction };
  const thread = api.schoolMailbox.thread.useQuery(input, {
    refetchInterval: ({ state }) =>
      state.data?.messages.some(
        (mail) => mail.direction === "outgoing" && mail.status === "sending",
      )
        ? 2_000
        : 15_000,
  });
  const [replyTarget, setReplyTarget] =
    useState<Extract<ThreadMessage, { direction: "received" }>>();
  const replyButton = useRef<HTMLButtonElement>(null);
  const messages = thread.data?.messages ?? [];
  const newest = messages.at(-1);
  const selected = messages.find(
    (mail) => mail.id === id && mail.direction === direction,
  );
  const latestReceived = messages
    .slice()
    .reverse()
    .find((mail) => mail.direction === "received");
  const reply = api.schoolMailbox.reply.useMutation({
    async onSuccess({ id: replyId }, draft) {
      await utils.schoolMailbox.thread.cancel(input);
      utils.schoolMailbox.thread.setData(input, (previous) => {
        if (
          !previous ||
          previous.messages.some(
            (mail) => mail.direction === "outgoing" && mail.id === replyId,
          )
        )
          return previous;
        return {
          ...previous,
          messages: [
            ...previous.messages,
            {
              id: replyId,
              date: new Date(),
              direction: "outgoing",
              from: previous.sender,
              to: replyTarget?.replyTo ? [replyTarget.replyTo] : [],
              subject: replyTarget?.replySubject ?? "",
              preview: draft.text.slice(0, 160),
              status: "sending",
            },
          ],
        };
      });
      setReplyTarget(undefined);
      void utils.schoolMailbox.thread.invalidate();
      void utils.schoolMailbox.list.invalidate();
    },
  });

  useEffect(() => {
    if (reply.isSuccess && !replyTarget) replyButton.current?.focus();
  }, [reply.isSuccess, replyTarget]);

  return (
    <>
      <SheetHeader className="space-y-1 pr-6 text-left">
        <SheetTitle className="break-words">
          {selected?.subject ?? "Email conversation"}
        </SheetTitle>
        <SheetDescription className="sr-only">
          Conversation messages, oldest first.
        </SheetDescription>
      </SheetHeader>
      {!thread.data ? (
        thread.isError ? (
          <p role="alert" className="text-sm">
            Couldn’t load this conversation.
          </p>
        ) : (
          <p role="status" className="text-sm">
            Loading conversation…
          </p>
        )
      ) : (
        <div className="min-w-0 space-y-4">
          {thread.isRefetchError && (
            <p role="status" className="text-sm text-muted-foreground">
              Couldn’t refresh the conversation. Retrying…
            </p>
          )}
          <ol className="space-y-2" aria-label="Conversation messages">
            {messages.map((mail) => (
              <li key={mail.direction + ":" + mail.id}>
                <ConversationMessage
                  mail={mail}
                  defaultOpen={mail === newest}
                  draftText={
                    mail.direction === "outgoing" && mail.id === reply.data?.id
                      ? reply.variables?.text
                      : undefined
                  }
                />
              </li>
            ))}
          </ol>
          {replyTarget?.replyTo ? (
            <div className="rounded-lg border p-3 sm:p-4">
              <SchoolMessageForm
                from={thread.data.sender}
                reply={{
                  to: replyTarget.replyTo,
                  subject: replyTarget.replySubject,
                }}
                sending={reply.isPending}
                failed={reply.isError}
                onCancel={() => setReplyTarget(undefined)}
                onSend={({ requestId, text, content }) =>
                  reply.mutate({
                    messageId: replyTarget.id,
                    requestId,
                    text,
                    content,
                  })
                }
              />
            </div>
          ) : latestReceived?.replyTo ? (
            <Button
              ref={replyButton}
              onClick={() => {
                reply.reset();
                setReplyTarget(latestReceived);
              }}
            >
              <Reply className="mr-2 size-4" aria-hidden="true" /> Reply
            </Button>
          ) : null}
        </div>
      )}
    </>
  );
}
