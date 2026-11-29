"use client";

// The export and delete buttons on the Your data page.

import { useState } from "react";
import { accountChanged } from "@/lib/client/account";
import { getUserId } from "@/lib/client/identity";

/** Delete asks the student to type "delete" first, because it can't be undone. */
export default function YourData() {
  const [busy, setBusy] = useState<"export" | "delete" | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [confirm, setConfirm] = useState("");

  async function exportData() {
    setBusy("export");
    setError("");
    try {
      const response = await fetch("/api/me", { headers: { "x-clueless-user": getUserId() } });
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error?.message ?? "Export failed.");
      const url = URL.createObjectURL(await response.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `clueless-my-data-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't reach the server.");
    } finally {
      setBusy(null);
    }
  }

  async function deleteData() {
    setBusy("delete");
    setError("");
    try {
      const response = await fetch("/api/me", {
        method: "DELETE",
        headers: { "content-type": "application/json", "x-clueless-account": "1", "x-clueless-user": getUserId() },
        body: JSON.stringify({ confirm: confirm.trim().toLowerCase() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message);
      const d = result.deleted;
      // Start fresh in this browser: a new anonymous id, no saved reports.
      try {
        for (const key of Object.keys(localStorage)) {
          if (key === "clueless:userId" || key.startsWith("clueless:report:")) localStorage.removeItem(key);
        }
      } catch {
        /* storage blocked */
      }
      accountChanged();
      setConfirm("");
      setDone(
        `Deleted ${d.sessions} practice session${d.sessions === 1 ? "" : "s"}, ${d.chats} chat${d.chats === 1 ? "" : "s"}` +
          (d.account ? " and your account." : "."),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't reach the server.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-8 flex flex-col gap-6">
      <section aria-labelledby="export-heading" className="card p-6">
        <h2 id="export-heading" className="text-lg font-bold">
          Download a copy
        </h2>
        <p className="mt-1 text-zinc-600">A JSON file with your profile, every practice session, and all your chats.</p>
        <button
          type="button"
          onClick={() => void exportData()}
          disabled={busy !== null}
          className="btn btn-secondary mt-4 min-h-11"
        >
          {busy === "export" ? "Preparing…" : "Download my data"}
        </button>
      </section>

      <section aria-labelledby="delete-heading" className="card border-pen/40 p-6">
        <h2 id="delete-heading" className="text-lg font-bold">
          Delete everything
        </h2>
        <p className="mt-1 text-zinc-600">
          Permanently deletes your practice history and chats, and your account if you&apos;re signed in. This
          can&apos;t be undone.
        </p>
        <form
          className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            void deleteData();
          }}
        >
          <label className="field flex-1">
            Type delete to confirm
            <input
              className="input"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
            />
          </label>
          <button
            className="btn min-h-11 bg-pen text-white hover:bg-pen/90"
            disabled={busy !== null || confirm.trim().toLowerCase() !== "delete"}
          >
            {busy === "delete" ? "Deleting…" : "Delete my data"}
          </button>
        </form>
      </section>

      {done && (
        <p role="status" className="font-semibold text-tick">
          {done}
        </p>
      )}
      {error && (
        <p role="alert" className="text-pen">
          {error}
        </p>
      )}
    </div>
  );
}
