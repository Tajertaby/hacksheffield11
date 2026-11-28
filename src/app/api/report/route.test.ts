import { afterEach, describe, expect, it, vi } from "vitest";

const privateSession = vi.fn();
vi.mock("@/lib/auth/account", () => ({ privateSession: (...a: unknown[]) => privateSession(...a) }));

const { GET } = await import("./route");

const report = (sessionId: string) => GET(new Request(`http://localhost/api/report?sessionId=${sessionId}`));
const ACCT = "acct-123e4567-e89b-12d3-a456-426614174000";

afterEach(() => {
  privateSession.mockReset();
  vi.restoreAllMocks();
});

describe("GET /api/report for account sessions", () => {
  it("returns 503 (not a crash) when account storage fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    privateSession.mockRejectedValue(new Error("connection refused"));
    expect((await report(ACCT)).status).toBe(503);
  });

  it("returns 503 when reading the report itself fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    privateSession.mockResolvedValue({ db: { getGapReport: () => Promise.reject(new Error("timeout")) } });
    expect((await report(ACCT)).status).toBe(503);
  });

  it("still returns 404 for someone else's session", async () => {
    privateSession.mockResolvedValue(null);
    expect((await report(ACCT)).status).toBe(404);
  });
});
