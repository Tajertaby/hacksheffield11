// Projects: folders the learner makes to group their saved lectures (for example one per module).
// Saved lectures live on this device, so projects do too: a small record in localStorage. Every
// change fires an event so each saved-lectures list on the page updates together.

/** A folder of saved lectures. */
export interface Project {
  id: string;
  name: string;
}

/** All projects, plus which project each lecture is in (lectures not listed are unsorted). */
export interface Projects {
  projects: Project[];
  placement: Record<string, string>;
}

const KEY = "clueless:projects";
/** Fired on window whenever projects change. */
export const PROJECTS_CHANGED = "clueless:projects-changed";
const EMPTY: Projects = { projects: [], placement: {} };

/** Trim and shorten a project name; empty names are not allowed. */
export function cleanName(name: string) {
  return name.replace(/\s+/g, " ").trim().slice(0, 60);
}

/** Read projects, dropping anything malformed and placements that point at missing projects. */
export function loadProjects(): Projects {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null") as Partial<Projects> | null;
    if (!raw || !Array.isArray(raw.projects)) return EMPTY;
    const projects = raw.projects.filter(
      (p): p is Project => typeof p?.id === "string" && typeof p?.name === "string" && !!cleanName(p.name),
    );
    const ids = new Set(projects.map((p) => p.id));
    const placement: Record<string, string> = {};
    for (const [lecture, project] of Object.entries(raw.placement ?? {})) {
      if (typeof project === "string" && ids.has(project)) placement[lecture] = project;
    }
    return { projects, placement };
  } catch {
    return EMPTY;
  }
}

function save(next: Projects) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage blocked: lasts for this visit */
  }
  window.dispatchEvent(new CustomEvent(PROJECTS_CHANGED, { detail: next }));
  return next;
}

/** Make a new project and return the updated set (unchanged if the name is empty). */
export function createProject(name: string): Projects {
  const current = loadProjects();
  const clean = cleanName(name);
  if (!clean) return current;
  const id = `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  return save({ ...current, projects: [...current.projects, { id, name: clean }] });
}

/** Rename a project. */
export function renameProject(id: string, name: string): Projects {
  const current = loadProjects();
  const clean = cleanName(name);
  if (!clean) return current;
  return save({ ...current, projects: current.projects.map((p) => (p.id === id ? { ...p, name: clean } : p)) });
}

/** Delete a project. Its lectures are kept and become unsorted. */
export function deleteProject(id: string): Projects {
  const current = loadProjects();
  const placement = Object.fromEntries(Object.entries(current.placement).filter(([, p]) => p !== id));
  return save({ projects: current.projects.filter((p) => p.id !== id), placement });
}

/** Put a lecture in a project, or take it out of any project with null. */
export function moveLecture(lectureId: string, projectId: string | null): Projects {
  const current = loadProjects();
  const placement = { ...current.placement };
  if (projectId && current.projects.some((p) => p.id === projectId)) placement[lectureId] = projectId;
  else delete placement[lectureId];
  return save({ ...current, placement });
}
