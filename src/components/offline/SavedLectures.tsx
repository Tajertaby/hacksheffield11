"use client";

// Lectures saved on this device, grouped into the learner's projects (folders such as one per
// module), with a way to move a lecture between projects and to remove one from your history.

/** List the lecture packs available on this device. */
import Link from "next/link";
import { useEffect, useState } from "react";
import type { StudyPack } from "@/shared/contract";
import { DEMO_LECTURE_ID } from "@/shared/fixtures/demo-pack";
import { listCachedPacks } from "@/lib/client/identity";
import { removeLectureFromHistory } from "@/lib/client/history";
import {
  createProject,
  deleteProject,
  loadProjects,
  moveLecture,
  PROJECTS_CHANGED,
  renameProject,
  type Projects,
} from "@/lib/client/projects";

/** Points right when a project is closed and down when it is open. */
function Chevron() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0 text-zinc-500 transition-transform group-open/project:rotate-90"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
    >
      <path d="m9 6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function FolderIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-sage" fill="currentColor">
      <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.6l2 2h8.4A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z" />
    </svg>
  );
}

/** Offer personal lectures for practice, including when the device is offline. */
/** The demo lecture is always listed; removing it only clears your practice on it. */
export default function SavedLectures({ refreshKey }: { refreshKey?: unknown }) {
  const [saved, setSaved] = useState<StudyPack[] | null>(null);
  const [folders, setFolders] = useState<Projects>({ projects: [], placement: {} });
  const [removing, setRemoving] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);

  useEffect(() => {
    // localStorage is only readable after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaved(listCachedPacks());
    setFolders(loadProjects());
  }, [refreshKey]);
  // Several lists can be on screen (or in other tabs): keep them all in step.
  useEffect(() => {
    const sync = () => setFolders(loadProjects());
    window.addEventListener(PROJECTS_CHANGED, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(PROJECTS_CHANGED, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  async function remove(p: StudyPack) {
    const ok = window.confirm(`Remove "${p.title}" from your history? It will also be removed from your progress.`);
    if (!ok) return;
    setRemoving(p.lectureId);
    setMessage("");
    try {
      await removeLectureFromHistory(p.lectureId);
      moveLecture(p.lectureId, null);
      setSaved(listCachedPacks());
      setMessage(`Removed "${p.title}".`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Couldn't remove it.");
    } finally {
      setRemoving(null);
    }
  }

  function removeProject(id: string, name: string) {
    if (!window.confirm(`Delete the project "${name}"? Its lectures stay saved, outside any project.`)) return;
    setFolders(deleteProject(id));
    setMessage(`Deleted the project "${name}".`);
  }

  const items = (saved ?? []).filter((p) => p.lectureId !== DEMO_LECTURE_ID);
  const { projects, placement } = folders;
  const unsorted = items.filter((p) => !placement[p.lectureId]);

  const row = (p: StudyPack) => (
    <li key={p.lectureId} className="flex flex-wrap items-center gap-x-2 border-b border-rule sm:flex-nowrap">
      {/* On narrow phones the details sit under the title instead of squeezing it. */}
      <Link
        href={`/teach/${encodeURIComponent(p.lectureId)}`}
        className="group flex min-w-0 flex-1 flex-col gap-0.5 py-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
      >
        <span className="font-bold text-ink group-hover:underline group-hover:decoration-2 group-hover:underline-offset-4">
          {p.title}
        </span>
        <span className="text-sm text-zinc-500 sm:shrink-0">{p.concepts.length} ideas</span>
      </Link>
      {projects.length > 0 && (
        <select
          aria-label={`Project for ${p.title}`}
          value={placement[p.lectureId] ?? ""}
          onChange={(e) => setFolders(moveLecture(p.lectureId, e.target.value || null))}
          className="input mb-3 min-h-11 max-w-[11rem] py-1.5 text-sm sm:mb-0"
        >
          <option value="">No project</option>
          {projects.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        onClick={() => void remove(p)}
        disabled={removing === p.lectureId}
        aria-label={`Remove ${p.title} from your history`}
        title="Remove from history"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-pen disabled:opacity-40"
      >
        <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13" />
        </svg>
      </button>
    </li>
  );

  return (
    <section aria-labelledby="saved-heading" className="flex flex-col gap-3">
      <h2 id="saved-heading" className="sr-only">
        Saved on this device
      </h2>
      {saved && !items.length && (
        <p className="border-t-2 border-ink py-4 text-zinc-600">No lectures saved on this device yet.</p>
      )}

      {items.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t-2 border-ink pt-3">
          {creating ? (
            <form
              className="flex w-full flex-wrap items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const name = String(new FormData(e.currentTarget).get("name") ?? "");
                const next = createProject(name);
                if (next.projects.length > projects.length) {
                  setFolders(next);
                  setMessage(
                    `Made the project "${next.projects.at(-1)?.name}". Use "Project" on a lecture to move it in.`,
                  );
                  setCreating(false);
                }
              }}
            >
              <label htmlFor="new-project" className="sr-only">
                Project name
              </label>
              <input
                id="new-project"
                name="name"
                autoFocus
                required
                maxLength={60}
                placeholder="e.g. COM2004 Data structures"
                className="input min-w-0 flex-1 py-2"
              />
              <button type="submit" className="btn btn-primary min-h-11 px-4 py-2 text-sm">
                Create
              </button>
              <button type="button" className="btn btn-ghost min-h-11 px-3 text-sm" onClick={() => setCreating(false)}>
                Cancel
              </button>
            </form>
          ) : (
            <button
              type="button"
              className="btn btn-secondary min-h-11 px-4 py-2 text-sm"
              onClick={() => setCreating(true)}
            >
              <FolderIcon />
              New project
            </button>
          )}
        </div>
      )}

      {projects.map((f) => {
        const inside = items.filter((p) => placement[p.lectureId] === f.id);
        return (
          <details key={f.id} open className="group/project">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 border-b border-rule py-2 font-bold text-ink [&::-webkit-details-marker]:hidden">
              <Chevron />
              <FolderIcon />
              <span className="min-w-0 flex-1 break-words">{f.name}</span>
              <span className="text-sm font-normal text-zinc-500">
                {inside.length} {inside.length === 1 ? "lecture" : "lectures"}
              </span>
            </summary>
            <div className="ps-4 sm:ps-7">
              {renaming === f.id ? (
                <form
                  className="flex flex-wrap items-center gap-2 py-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setFolders(renameProject(f.id, String(new FormData(e.currentTarget).get("name") ?? "")));
                    setRenaming(null);
                  }}
                >
                  <label htmlFor={`rename-${f.id}`} className="sr-only">
                    New name for {f.name}
                  </label>
                  <input
                    id={`rename-${f.id}`}
                    name="name"
                    defaultValue={f.name}
                    autoFocus
                    required
                    maxLength={60}
                    className="input min-w-0 flex-1 py-2"
                  />
                  <button type="submit" className="btn btn-primary min-h-11 px-4 py-2 text-sm">
                    Save
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost min-h-11 px-3 text-sm"
                    onClick={() => setRenaming(null)}
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <div className="flex gap-1 py-1">
                  <button
                    type="button"
                    className="btn btn-ghost min-h-11 px-2 text-sm"
                    aria-label={`Rename the project ${f.name}`}
                    onClick={() => setRenaming(f.id)}
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost min-h-11 px-2 text-sm hover:text-pen"
                    aria-label={`Delete the project ${f.name}`}
                    onClick={() => removeProject(f.id, f.name)}
                  >
                    Delete
                  </button>
                </div>
              )}
              {inside.length ? (
                <ul>{inside.map(row)}</ul>
              ) : (
                <p className="border-b border-rule py-3 text-sm text-zinc-600">
                  Empty. Choose this project from the menu on a lecture to move it here.
                </p>
              )}
            </div>
          </details>
        );
      })}

      {unsorted.length > 0 &&
        (projects.length ? (
          <details open className="group/project">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 border-b border-rule py-2 font-bold text-ink [&::-webkit-details-marker]:hidden">
              <Chevron />
              <span className="min-w-0 flex-1">Other lectures</span>
              <span className="text-sm font-normal text-zinc-500">{unsorted.length}</span>
            </summary>
            <ul className="ps-4 sm:ps-7">{unsorted.map(row)}</ul>
          </details>
        ) : (
          <ul>{unsorted.map(row)}</ul>
        ))}

      {message && (
        <p role="status" className="text-sm text-zinc-600">
          {message}
        </p>
      )}
    </section>
  );
}
