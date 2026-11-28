import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const query = vi.fn();
const takeAttempt = vi.fn();
vi.mock("@/lib/auth/account", () => ({
  accountFor: async () => null,
  accountPool: () => ({ query }),
}));
vi.mock("@/lib/auth/limits", () => ({
  clientKey: () => "1.1.1.1",
  takeAttempt: (...a: unknown[]) => takeAttempt(...a),
}));

const { POST } = await import("./route");

const send = (body: Record<string, unknown>) =>
  POST(
    new Request("http://localhost/api/contact", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
const valid = { topic: "bug", email: "sam@uni.ac.uk", message: "The mic button did nothing on /teach." };

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgres://example");
  query.mockReset().mockResolvedValue({ rowCount: 1 });
  takeAttempt.mockReset().mockResolvedValue(true);
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/contact", () => {
  it("saves a valid report", async () => {
    expect((await send({ ...valid, page: "/teach" })).status).toBe(200);
    expect(query.mock.calls[0][1]).toContain("The mic button did nothing on /teach.");
  });

  it("rejects missing email, unknown topic and too-short messages", async () => {
    expect((await send({ ...valid, email: "nope" })).status).toBe(400);
    expect((await send({ ...valid, topic: "spam" })).status).toBe(400);
    expect((await send({ ...valid, message: "broken" })).status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });

  it("quietly drops bot submissions", async () => {
    expect((await send({ ...valid, website: "http://spam.example" })).status).toBe(200);
    expect(query).not.toHaveBeenCalled();
  });

  it("rate-limits repeated messages", async () => {
    takeAttempt.mockResolvedValue(false);
    expect((await send(valid)).status).toBe(429);
  });
});
