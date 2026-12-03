export function inboundThreadKeys(sesMessageId: string, mime: Uint8Array) {
  const headers = Buffer.from(mime.subarray(0, 65_536))
    .toString("latin1")
    .split(/\r?\n\r?\n/, 1)[0]!
    .replace(/\r?\n[ \t]+/g, " ");
  const keys = new Set([`in:${sesMessageId}`]);
  for (const line of headers.split(/\r?\n/)) {
    if (!/^(message-id|in-reply-to|references):/i.test(line)) continue;
    for (const match of line.matchAll(/<([^\s<>]{1,254})>/g)) {
      const address = match[1]!;
      const at = address.lastIndexOf("@");
      if (at < 1 || at === address.length - 1 || !/^[!-~]+$/.test(address))
        continue;
      const local = address.slice(0, at);
      const domain = address.slice(at + 1).toLowerCase();
      keys.add(
        /^[a-z0-9-]+\.amazonses\.com$|^amazonses\.com$/.test(domain) &&
          /^[\w-]{1,128}$/.test(local)
          ? `ses:${local}`
          : `mid:${local}@${domain}`,
      );
    }
  }
  return [...keys];
}
