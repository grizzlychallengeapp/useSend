"use client";

import { useId, useRef, useState } from "react";
import { SendHorizonal } from "lucide-react";
import { Editor, type EditorProps } from "@usesend/email-editor";
import { Button } from "@usesend/ui/src/button";
import { Input } from "@usesend/ui/src/input";

export type SchoolMessageDraft = {
  to: string;
  subject: string;
  text: string;
  content: string;
  requestId: string;
};

export function SchoolMessageForm({
  from,
  reply,
  sending,
  failed,
  onCancel,
  onSend,
}: {
  from: string;
  reply?: { to: string; subject: string };
  sending: boolean;
  failed: boolean;
  onCancel: () => void;
  onSend: (draft: SchoolMessageDraft) => void;
}) {
  const toId = useId();
  const subjectId = useId();
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState<{
    text: string;
    content: EditorProps["initialContent"];
  }>();
  const requestId = useRef<string | undefined>(undefined);
  const content = body ? JSON.stringify(body.content) : "";
  const tooLong = (body?.text.length ?? 0) > 20_000 || content.length > 100_000;
  const ready = Boolean(
    (reply?.to ?? to.trim()) &&
    (reply?.subject ?? subject.trim()) &&
    body?.text.trim() &&
    !tooLong,
  );

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready || !body || sending) return;
        requestId.current ??= crypto.randomUUID();
        onSend({
          to: reply?.to ?? to.trim(),
          subject: reply?.subject ?? subject.trim(),
          requestId: requestId.current,
          text: body.text,
          content,
        });
      }}
    >
      {reply ? (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 border-b pb-3 text-sm [&_dd]:break-words [&_dt]:font-medium">
          <dt>From</dt>
          <dd>{from}</dd>
          <dt>To</dt>
          <dd>{reply.to}</dd>
          <dt>Subject</dt>
          <dd>{reply.subject}</dd>
        </dl>
      ) : (
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 text-sm">
          <span className="font-medium">From</span>
          <span className="break-words px-3 text-muted-foreground">{from}</span>
          <label htmlFor={toId} className="font-medium">
            To
          </label>
          <Input
            id={toId}
            type="email"
            placeholder="name@example.com"
            maxLength={254}
            value={to}
            required
            disabled={sending}
            onChange={(event) => {
              requestId.current = undefined;
              setTo(event.target.value);
            }}
          />
          <label htmlFor={subjectId} className="font-medium">
            Subject
          </label>
          <Input
            id={subjectId}
            required
            maxLength={496}
            value={subject}
            disabled={sending}
            onChange={(event) => {
              requestId.current = undefined;
              setSubject(event.target.value);
            }}
          />
        </div>
      )}

      <Editor
        compact={{
          label: reply ? "Your reply" : "Message",
          placeholder: reply ? "Write your reply…" : "Write your message…",
          readOnly: sending,
          scrollable: Boolean(reply),
        }}
        onUpdate={(editor) => {
          requestId.current = undefined;
          setBody({ text: editor.getText(), content: editor.getJSON() });
        }}
      />
      {tooLong && (
        <p className="text-sm text-destructive" role="alert">
          Shorten your message before sending.
        </p>
      )}
      {failed && (
        <p className="text-sm text-destructive" role="alert">
          Couldn’t queue the message. Try again.
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={sending}
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={sending || !ready}>
          <SendHorizonal className="mr-2 size-4" />
          {sending ? "Queuing…" : reply ? "Send reply" : "Send email"}
        </Button>
      </div>
    </form>
  );
}
