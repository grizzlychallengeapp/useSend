import { beforeEach, expect, it, vi } from "vitest";
import { createCallerFactory } from "~/server/api/trpc";
import { db } from "~/server/db";
import { schoolMailboxRouter } from "./school-mailbox";

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    $queryRaw: vi.fn(),
    teamUser: { findFirst: vi.fn() },
    domain: { findFirst: vi.fn() },
    inboundMail: { findFirst: vi.fn(), updateMany: vi.fn() },
  },
}));
vi.mock("~/server/db", () => ({ db: mockDb }));
vi.mock("~/server/auth", () => ({ getServerAuthSession: vi.fn() }));
vi.mock("~/server/service/email-service", () => ({ sendEmail: vi.fn() }));
vi.mock("@usesend/email-editor/src/renderer", () => ({
  EmailRenderer: vi.fn(),
}));
vi.mock("~/server/service/self-hosted-mail-bootstrap", () => ({
  readSelfHostedMailSettings: () => ({ sender: "hello@school.example.test" }),
}));

const createCaller = createCallerFactory(schoolMailboxRouter);
function caller(schoolDashboardOrigin?: string) {
  return createCaller({
    db,
    headers: new Headers(),
    session: {
      expires: "2030-01-01T00:00:00Z",
      schoolDashboardOrigin,
      user: { id: 1, isWaitlisted: false, isAdmin: false, isBetaUser: true },
    },
  });
}

beforeEach(() => {
  mockDb.teamUser.findFirst.mockResolvedValue({ team: { id: 12 } });
  mockDb.domain.findFirst.mockResolvedValue({ id: 23 });
});

it("marks only an unread message in the current school mailbox", async () => {
  await caller("https://school.example.test").markRead("mail-1");
  expect(mockDb.inboundMail.updateMany).toHaveBeenCalledWith({
    where: {
      teamId: 12,
      domainId: 23,
      recipient: "hello@school.example.test",
      sesMessageId: "mail-1",
      readAt: null,
    },
    data: { readAt: expect.any(Date) },
  });
});

it("requires a school dashboard session to mark a message read", async () => {
  await expect(caller().markRead("mail-1")).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
  expect(mockDb.inboundMail.updateMany).not.toHaveBeenCalled();
});

it("shows the first readable line of an HTML message whose body starts past the sample", async () => {
  const header =
    "From: Avery <avery@example.test>\r\nSubject: Volunteer schedule\r\nContent-Type: text/html\r\n\r\n";
  mockDb.$queryRaw
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([{ id: "html-1", keys: ["in:html-1"] }])
    .mockResolvedValueOnce([
      {
        id: "html-1",
        date: new Date(0),
        sample: Buffer.from(header),
        truncated: true,
        unread: true,
      },
    ]);
  mockDb.inboundMail.findFirst.mockResolvedValue({
    mime: Buffer.from(
      header + "<p>Meet at the west entrance.</p><p>Bring a badge.</p>",
    ),
  });
  const inbox = await caller("https://school.example.test").list({
    folder: "inbox",
    page: 1,
  });
  expect(inbox.messages[0]).toMatchObject({
    id: "html-1",
    subject: "Volunteer schedule",
    preview: "Meet at the west entrance.",
    unread: true,
    participants: ["Avery"],
    messageCount: 1,
  });
  expect(mockDb.inboundMail.findFirst).toHaveBeenCalledWith({
    where: {
      teamId: 12,
      domainId: 23,
      recipient: "hello@school.example.test",
      sesMessageId: "html-1",
    },
    select: { mime: true },
  });
});
