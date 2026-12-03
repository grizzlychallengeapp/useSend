import { describe, expect, it } from "vitest";
import { readInboundMessage } from "./inbound-reply";
import { inboundReplyDocument } from "./inbound-reply-document";

describe("received email replies", () => {
  it("uses the original reply mailbox and MIME message identifier", async () => {
    const message = await readInboundMessage(
      Buffer.from(
        [
          "From: Avery Taylor <avery@example.test>",
          "Reply-To: replies@example.test",
          "Subject: =?UTF-8?Q?Saturday_check-in?=",
          "Message-ID: <original@example.test>",
          "References: <parent@example.test>",
          "Content-Type: text/plain; charset=utf-8",
          "",
          "What time should the volunteers arrive?",
        ].join("\r\n"),
      ),
    );
    expect(message).toMatchObject({
      from: "avery@example.test",
      replyTo: "replies@example.test",
      replySubject: "Re: Saturday check-in",
      text: "What time should the volunteers arrive?",
      headers: {
        "In-Reply-To": "<original@example.test>",
        References: "<parent@example.test> <original@example.test>",
      },
    });
  });

  it("leaves replies unavailable for a multi-address Reply-To", async () => {
    const message = await readInboundMessage(
      Buffer.from(
        "From: avery@example.test\r\nReply-To: avery@example.test, jordan@example.test\r\nSubject: Re: Arrival\r\n\r\nHello",
      ),
    );
    expect(message.replyTo).toBeNull();
    expect(message.replySubject).toBe("Re: Arrival");
    expect(message.headers).toBeUndefined();
  });

  it("keeps the parent reference when a sender only includes In-Reply-To", async () => {
    const message = await readInboundMessage(
      Buffer.from(
        "From: avery@example.test\r\nMessage-ID: <follow-up@example.test>\r\n" +
          "In-Reply-To: <parent@example.test>\r\n\r\nHello",
      ),
    );
    expect(message.headers?.References).toBe(
      "<parent@example.test> <follow-up@example.test>",
    );
  });
});

describe("rich reply content", () => {
  function draft(mark: { type: string; attrs?: Record<string, string> }) {
    return JSON.stringify({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "See the schedule", marks: [mark] }],
        },
      ],
    });
  }

  it("keeps supported formatting and strips unused attributes", () => {
    const value = draft({
      type: "link",
      attrs: { href: "https://example.test/arrivals", target: "custom" },
    });
    expect(inboundReplyDocument.parse(value)).toEqual(
      JSON.parse(
        draft({
          type: "link",
          attrs: { href: "https://example.test/arrivals" },
        }),
      ),
    );
    const bold = draft({ type: "bold" });
    expect(inboundReplyDocument.parse(bold)).toEqual(JSON.parse(bold));
  });

  it("rejects unsupported marks and unsafe link schemes", () => {
    for (const value of [
      draft({ type: "constructor" }),
      draft({ type: "link", attrs: { href: "javascript:alert(1)" } }),
    ]) {
      expect(inboundReplyDocument.safeParse(value).success).toBe(false);
    }
  });
});
