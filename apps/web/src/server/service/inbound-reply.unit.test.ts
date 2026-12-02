import { describe, expect, it } from "vitest";
import { readInboundMessage } from "./inbound-reply";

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
});
