import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { NewProject, Project, ProjectUpdate } from "@/lib/types/project";
import { idbStorage } from "./idbStorage";

interface ProjectState {
  projects: Record<string, Project>;
  hasHydrated: boolean;

  addProject: (input: NewProject) => string;
  addProjectAsync: (input: NewProject) => Promise<string>;
  updateProject: (id: string, update: ProjectUpdate) => void;
  deleteProject: (id: string) => void;
  getProject: (id: string) => Project | undefined;
  setCurrentStepIndex: (id: string, index: number) => void;
  incrementSecondaryCounter: (projectId: string) => void;
  decrementSecondaryCounter: (projectId: string) => void;
  resetSecondaryCounter: (projectId: string) => void;
  updateSecondaryCounterLabel: (projectId: string, label: string) => void;
  setImageLineYPercent: (projectId: string, yPercent: number) => void;
}

const now = () => new Date().toISOString();

const createProject = (input: NewProject): Project => {
  const timestamp = now();
  return {
    ...input,
    id: crypto.randomUUID(),
    currentStepIndex: 0,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
};

const clampStep = (index: number, project: Project) => {
  const rounded = Math.max(0, Math.round(index));
  // Uploaded patterns have no generated step total; their primary counter is
  // an open-ended row counter instead of an instruction index.
  if (project.category === "uploaded-image") return rounded;
  return Math.min(rounded, Math.max(0, project.instructions.length - 1));
};

const clampPercent = (value: number) =>
  Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));

export const useProjectStore = create<ProjectState>()(
  persist(
    (set, get) => ({
      projects: {},
      hasHydrated: false,

      addProject: (input) => {
        const project = createProject(input);
        set((state) => ({
          projects: { ...state.projects, [project.id]: project },
        }));
        return project.id;
      },

      addProjectAsync: async (input) => {
        const project = createProject(input);
        try {
          // zustand/persist returns the storage promise from set at runtime,
          // although its public typing does not expose it.
          await (set((state) => ({
            projects: { ...state.projects, [project.id]: project },
          })) as unknown as Promise<void>);
          return project.id;
        } catch (error) {
          await (set((state) => {
            const projects = { ...state.projects };
            delete projects[project.id];
            return { projects };
          }) as unknown as Promise<void>).catch(() => undefined);
          throw error;
        }
      },

      updateProject: (id, update) =>
        set((state) => {
          const project = state.projects[id];
          if (!project) return state;
          const merged = { ...project, ...update };
          return {
            projects: {
              ...state.projects,
              [id]: {
                ...merged,
                currentStepIndex: clampStep(merged.currentStepIndex, merged),
                updatedAt: now(),
              },
            },
          };
        }),

      deleteProject: (id) =>
        set((state) => {
          const projects = { ...state.projects };
          delete projects[id];
          return { projects };
        }),

      getProject: (id) => get().projects[id],

      setCurrentStepIndex: (id, index) =>
        set((state) => {
          const project = state.projects[id];
          if (!project) return state;
          return {
            projects: {
              ...state.projects,
              [id]: {
                ...project,
                currentStepIndex: clampStep(index, project),
                updatedAt: now(),
              },
            },
          };
        }),

      incrementSecondaryCounter: (projectId) =>
        set((state) => {
          const project = state.projects[projectId];
          if (!project) return state;
          return {
            projects: {
              ...state.projects,
              [projectId]: {
                ...project,
                secondaryRowCount: (project.secondaryRowCount ?? 0) + 1,
                updatedAt: now(),
              },
            },
          };
        }),

      decrementSecondaryCounter: (projectId) =>
        set((state) => {
          const project = state.projects[projectId];
          if (!project) return state;
          return {
            projects: {
              ...state.projects,
              [projectId]: {
                ...project,
                secondaryRowCount: Math.max(
                  0,
                  (project.secondaryRowCount ?? 0) - 1,
                ),
                updatedAt: now(),
              },
            },
          };
        }),

      resetSecondaryCounter: (projectId) =>
        set((state) => {
          const project = state.projects[projectId];
          if (!project) return state;
          return {
            projects: {
              ...state.projects,
              [projectId]: {
                ...project,
                secondaryRowCount: 0,
                updatedAt: now(),
              },
            },
          };
        }),

      updateSecondaryCounterLabel: (projectId, label) =>
        set((state) => {
          const project = state.projects[projectId];
          if (!project) return state;
          return {
            projects: {
              ...state.projects,
              [projectId]: {
                ...project,
                secondaryCounterLabel: label,
                updatedAt: now(),
              },
            },
          };
        }),

      setImageLineYPercent: (projectId, yPercent) =>
        set((state) => {
          const project = state.projects[projectId];
          if (!project) return state;
          return {
            projects: {
              ...state.projects,
              [projectId]: {
                ...project,
                imageLineYPercent: clampPercent(yPercent),
                updatedAt: now(),
              },
            },
          };
        }),
    }),
    {
      name: "fiber-craft-projects",
      version: 5,
      storage: createJSONStorage(() => idbStorage),
      partialize: ({ projects }) => ({ projects }),
      migrate: (persisted, version) => {
        if (version >= 2 && version <= 4) {
          const { projects } = persisted as {
            projects: Record<string, Project>;
          };
          return {
            projects: Object.fromEntries(
              Object.entries(projects).map(([id, p]) => [
                id,
                {
                  ...p,
                  colorworkData: p.colorworkData ?? null,
                  hatData: p.hatData ?? null,
                  sockData: p.sockData ?? null,
                },
              ]),
            ),
          };
        }
        // Phase 1 drafts used a different shape; start fresh rather than migrate.
        return { projects: {} };
      },
      // IndexedDB only exists in the browser; StoreHydrator rehydrates on mount.
      skipHydration: true,
      onRehydrateStorage: () => () => {
        useProjectStore.setState({ hasHydrated: true });
      },
    },
  ),
);
