import { expect, it } from "vitest";
import { inboundThreadKeys } from "./mail-thread-keys";

it("links a received follow-up to its RFC ancestors and SES reply", () => {
  const mime = Buffer.from(
    [
      "Message-ID: <FollowUp@EXAMPLE.test>",
      "In-Reply-To: <ses-reply-1@us-west-2.amazonses.com>",
      "References: <first@example.test>",
      " <earlier@example.test><ses-reply-1@email.amazonses.com>",
      "Subject: Re: Example conversation",
      "",
      "References: <text-in-the-body@example.test>",
    ].join("\r\n"),
  );
  expect(inboundThreadKeys("receipt-1", mime)).toEqual([
    "in:receipt-1",
    "mid:FollowUp@example.test",
    "ses:ses-reply-1",
    "mid:first@example.test",
    "mid:earlier@example.test",
  ]);
});

it("uses the receipt identity for a message without valid threading headers", () => {
  const mime = Buffer.from(
    "Subject: Same subject\r\nIn-Reply-To: <no-domain>\r\n\r\nHello",
  );
  expect(inboundThreadKeys("receipt-2", mime)).toEqual(["in:receipt-2"]);
});
