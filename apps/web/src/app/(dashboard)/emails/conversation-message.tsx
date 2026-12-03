"use client";

import { useEffect, useRef, useState } from "react";
import { formatDate } from "date-fns";
import { ChevronDown } from "lucide-react";
import { Button } from "@usesend/ui/src/button";
import { api } from "~/trpc/react";
import EmailDetails from "./email-details";
import type { ThreadMessage } from "./school-mail-thread";

const statusLabels = {
  sending: "Sending…",
  sent: "Sent",
  failed: "Failed",
};

export function ConversationMessage({
  mail,
  defaultOpen,
  draftText,
}: {
  mail: ThreadMessage;
  defaultOpen: boolean;
  draftText?: string;
}) {
  const [expanded, setExpanded] = useState<boolean>();
  const [showDelivery, setShowDelivery] = useState(false);
  const open = expanded ?? defaultOpen;
  const incoming = mail.direction === "received";
  const sender = incoming
    ? mail.fromName || mail.from || "Unknown sender"
    : "School";
  const body = api.schoolMailbox.message.useQuery(mail.id, {
    enabled: incoming && open,
  });
  const messageBody = useRef<HTMLDivElement>(null);
  const utils = api.useUtils();
  const { mutate: markRead, isIdle } = api.schoolMailbox.markRead.useMutation({
    onSuccess(_, id) {
      utils.schoolMailbox.message.setData(
        id,
        (message) => message && { ...message, unread: false },
      );
      void utils.schoolMailbox.list.invalidate();
    },
  });
  const unread = body.data?.unread;
  useEffect(() => {
    const element = messageBody.current;
    if (!incoming || !open || !unread || !isIdle || !element) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      markRead(mail.id);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [incoming, open, unread, isIdle, mail.id, markRead]);
  const outgoing = api.email.getEmail.useQuery(
    { id: mail.id },
    { enabled: !incoming && open },
  );
  const text = incoming ? body.data?.text : (draftText ?? outgoing.data?.text);
  const bodyQuery = incoming ? body : outgoing;

  return (
    <div className="min-w-0 rounded-lg border bg-card">
      <button
        type="button"
        aria-expanded={open}
        className="flex w-full min-w-0 items-start gap-3 rounded-lg p-3 text-left hover:bg-muted/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2 sm:p-4"
        onClick={() => setExpanded(!open)}
      >
        <span
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-medium text-primary"
          aria-hidden="true"
        >
          {sender.slice(0, 1).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm font-medium">
            {sender}
          </span>
          {!open && mail.preview && (
            <span className="block truncate text-sm text-muted-foreground">
              {mail.preview}
            </span>
          )}
          <span className="block text-xs text-muted-foreground">
            <time dateTime={mail.date.toISOString()}>
              {formatDate(mail.date, "MMM d, yyyy 'at' h:mm a")}
            </time>
          </span>
        </span>
        <ChevronDown
          className={open ? "size-4 shrink-0 rotate-180" : "size-4 shrink-0"}
          aria-hidden="true"
        />
      </button>
      {!incoming && (
        <p
          role="status"
          className={
            mail.status === "sent"
              ? "sr-only"
              : "px-3 pb-3 text-xs sm:px-4 " +
                (mail.status === "failed"
                  ? "text-destructive"
                  : "text-muted-foreground")
          }
        >
          {statusLabels[mail.status]}
        </p>
      )}
      {open && (
        <div className="space-y-3 border-t p-3 sm:p-4">
          <p className="break-words text-xs text-muted-foreground">
            {(!incoming || mail.fromName) && mail.from && (
              <span className="block">From {mail.from}</span>
            )}
            To {mail.to.join(", ")}
          </p>
          <div
            ref={messageBody}
            className="whitespace-pre-wrap break-words text-sm leading-relaxed"
          >
            {text ||
              (bodyQuery.isPending
                ? "Loading message…"
                : bodyQuery.isError
                  ? "Couldn’t load this message."
                  : "No readable message body.")}
          </div>
          {!incoming && (
            <>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-expanded={showDelivery}
                onClick={() => setShowDelivery(!showDelivery)}
              >
                {showDelivery ? "Hide delivery details" : "Delivery details"}
              </Button>
              {showDelivery && (
                <EmailDetails
                  emailId={mail.id}
                  accepted={mail.status === "sent"}
                />
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
