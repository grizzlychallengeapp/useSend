import { simpleParser, type AddressObject } from "mailparser";
import { z } from "zod";

const mailbox = z.string().email().max(254);
const messageIdPattern = /^<[!-~]{1,254}>$/;

function singleAddress(header: AddressObject | undefined) {
  if (header?.value.length !== 1) return null;
  const parsed = mailbox.safeParse(header.value[0]?.address);
  return parsed.success ? parsed.data : null;
}

function validMessageId(value: string) {
  return (
    messageIdPattern.test(value) &&
    !/[<>]/.test(value.slice(1, -1)) &&
    value.includes("@")
  );
}

export function inboundPreview(text: string) {
  return (text.trim().split(/\r\n?|\n/, 1)[0] ?? "").trim().slice(0, 160);
}

export async function readInboundMessage(
  mime: Uint8Array,
  headersOnly = false,
) {
  const parsed = await simpleParser(Buffer.from(mime), {
    skipHtmlToText: headersOnly,
    skipTextToHtml: true,
    skipImageLinks: true,
  });
  const replyTo = singleAddress(parsed.replyTo ?? parsed.from);
  const subject =
    parsed.subject?.replace(/\s+/g, " ").trim().slice(0, 496) || "(No subject)";
  const messageId = parsed.messageId ?? "";
  const priorReferences =
    typeof parsed.references === "string"
      ? parsed.references.split(/\s+/)
      : (parsed.references ?? parsed.inReplyTo?.split(/\s+/) ?? []);
  const references = priorReferences.concat(messageId).filter(validMessageId);
  return {
    subject,
    from: singleAddress(parsed.from),
    fromName: parsed.from?.value[0]?.name?.slice(0, 200) || null,
    replyTo,
    replySubject: /^re\s*:/i.test(subject) ? subject : "Re: " + subject,
    text: parsed.text?.trim().slice(0, 100_000) ?? "",
    headers: validMessageId(messageId)
      ? {
          "In-Reply-To": messageId,
          References: [...new Set(references)].slice(-10).join(" "),
        }
      : undefined,
  };
}
