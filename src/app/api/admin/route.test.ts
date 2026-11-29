import { afterEach, describe, expect, it, vi } from "vitest";

const accountFor = vi.fn();
const adminOverview = vi.fn(async () => ({ usage: { accounts: 3 } }));
vi.mock("@/lib/auth/account", () => ({ accountFor: (...a: unknown[]) => accountFor(...a) }));
vi.mock("@/lib/admin/stats", async (orig) => ({
  ...(await orig<typeof import("@/lib/admin/stats")>()),
  adminOverview: () => adminOverview(),
}));

const { GET } = await import("./route");
const open = () => GET(new Request("http://localhost/api/admin"));
const as = (username: string | null) =>
  accountFor.mockResolvedValue(username ? { id: "acct-1", username, fullName: null, email: null, phone: null } : null);

afterEach(() => {
  vi.unstubAllEnvs();
  accountFor.mockReset();
  adminOverview.mockClear();
});

describe("GET /api/admin", () => {
  it("lets listed admins in (case-insensitive, comma-separated)", async () => {
    vi.stubEnv("ADMIN_USERNAMES", "someone_else, Christos ");
    as("christos");
    const res = await open();
    expect(res.status).toBe(200);
    expect((await res.json()).usage.accounts).toBe(3);
  });

  it("is a 404 for everyone else, and reads nothing", async () => {
    vi.stubEnv("ADMIN_USERNAMES", "christos");
    as("student");
    expect((await open()).status).toBe(404);
    as(null);
    expect((await open()).status).toBe(404);
    vi.stubEnv("ADMIN_USERNAMES", "");
    as("christos");
    expect((await open()).status).toBe(404);
    expect(adminOverview).not.toHaveBeenCalled();
  });
});
