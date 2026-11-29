// Checks the saved-lecture projects store: creating, moving, renaming, deleting and bad data.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createProject, deleteProject, loadProjects, moveLecture, renameProject } from "./projects";

let items: Record<string, string>;
beforeEach(() => {
  items = {};
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => items[k] ?? null,
    setItem: (k: string, v: string) => {
      items[k] = v;
    },
  });
  vi.stubGlobal("window", { dispatchEvent: vi.fn() });
});

describe("projects", () => {
  it("creates a project and files a lecture in it", () => {
    const { projects } = createProject("  COM2004   Data structures ");
    expect(projects).toEqual([{ id: expect.any(String), name: "COM2004 Data structures" }]);
    const { placement } = moveLecture("hash-maps-1", projects[0].id);
    expect(placement).toEqual({ "hash-maps-1": projects[0].id });
    expect(loadProjects().placement["hash-maps-1"]).toBe(projects[0].id);
  });

  it("refuses empty names and unknown projects", () => {
    expect(createProject("   ").projects).toEqual([]);
    expect(moveLecture("lecture", "no-such-project").placement).toEqual({});
  });

  it("renames, and deleting a project keeps its lectures as unsorted", () => {
    const id = createProject("Week 1").projects[0].id;
    moveLecture("a", id);
    expect(renameProject(id, "Week one").projects[0].name).toBe("Week one");
    expect(deleteProject(id)).toEqual({ projects: [], placement: {} });
  });

  it("takes a lecture out of its project", () => {
    const id = createProject("Week 1").projects[0].id;
    moveLecture("a", id);
    expect(moveLecture("a", null).placement).toEqual({});
  });

  it("ignores broken or stale saved data", () => {
    items["clueless:projects"] = "{nope";
    expect(loadProjects()).toEqual({ projects: [], placement: {} });
    items["clueless:projects"] = JSON.stringify({
      projects: [{ id: "x", name: "X" }],
      placement: { a: "x", b: "gone" },
    });
    expect(loadProjects()).toEqual({ projects: [{ id: "x", name: "X" }], placement: { a: "x" } });
  });
});
