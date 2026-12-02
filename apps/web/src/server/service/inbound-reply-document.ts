import { z } from "zod";

const mark = z.discriminatedUnion("type", [
  z.object({ type: z.enum(["bold", "italic", "underline", "strike", "code"]) }),
  z.object({
    type: z.literal("link"),
    attrs: z.object({
      href: z
        .string()
        .max(2048)
        .url()
        .regex(/^(https?:\/\/|mailto:)/i),
    }),
  }),
]);

const inline = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("text"),
    text: z.string().min(1),
    marks: z.array(mark).max(6).optional(),
  }),
  z.object({ type: z.literal("hardBreak") }),
]);

const paragraph = z.object({
  type: z.literal("paragraph"),
  content: z.array(inline).optional(),
});

type Block =
  | z.infer<typeof paragraph>
  | {
      type: "bulletList" | "orderedList" | "listItem";
      content: Block[];
    };

function block(depth: number): z.ZodType<Block> {
  if (depth === 0) return paragraph;
  return z.union([
    paragraph,
    z.object({
      type: z.enum(["bulletList", "orderedList", "listItem"]),
      content: z.array(block(depth - 1)),
    }),
  ]);
}

const document = z.object({
  type: z.literal("doc"),
  content: z.array(block(12)).min(1),
});

export const inboundReplyDocument = z
  .string()
  .max(100_000)
  .transform((value, ctx) => {
    try {
      const parsed = document.safeParse(JSON.parse(value));
      if (parsed.success) return parsed.data;
    } catch {
      // Invalid JSON is reported as a reply validation error.
    }
    ctx.addIssue({ code: "custom", message: "Invalid reply content." });
    return z.NEVER;
  });
