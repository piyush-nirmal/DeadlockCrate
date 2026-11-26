export interface SimProcess {
  id: string;
  priority: number; // 1 (lowest) to 10 (highest)
  alive: boolean;
  x: number;
  y: number;
}

export interface SimResource {
  id: string;
  totalInstances: number;
  availableInstances: number;
  x: number;
  y: number;
}

export interface RagState {
  processes: SimProcess[];
  resources: SimResource[];
  /** ResourceId -> array of ProcessIds holding an instance */
  allocations: Record<string, string[]>;
  /** ProcessId -> array of requested ResourceIds */
  requests: Record<string, string[]>;
  deadlockedNodeIds: string[];
  deadlockedEdges: string[];
}

export class DeadlockDetectedError extends Error {
  public readonly deadlockedProcesses: SimProcess[];
  public readonly cycleNodeIds: string[];
  public readonly cycleEdges: string[];

  constructor(
    message: string,
    deadlockedProcesses: SimProcess[],
    cycleNodeIds: string[],
    cycleEdges: string[]
  ) {
    super(message);
    this.name = 'DeadlockDetectedException';
    this.deadlockedProcesses = deadlockedProcesses;
    this.cycleNodeIds = cycleNodeIds;
    this.cycleEdges = cycleEdges;
  }
}

export function createInitialState(): RagState {
  return loadDeadlockPresetState(760, 440);
}

export function loadDeadlockPresetState(width = 760, height = 440): RagState {
  const leftX = Math.round(width * 0.28);
  const rightX = Math.round(width * 0.72);
  const topY = Math.round(height * 0.34);
  const botY = Math.round(height * 0.68);

  return {
    processes: [
      { id: 'P1', priority: 6, alive: true, x: leftX, y: topY },
      { id: 'P2', priority: 3, alive: true, x: leftX, y: botY },
    ],
    resources: [
      { id: 'R1', totalInstances: 1, availableInstances: 0, x: rightX, y: topY },
      { id: 'R2', totalInstances: 1, availableInstances: 0, x: rightX, y: botY },
    ],
    allocations: {
      R1: ['P1'],
      R2: ['P2'],
    },
    requests: {
      P1: ['R2'],
      P2: ['R1'],
    },
    deadlockedNodeIds: [],
    deadlockedEdges: [],
  };
}

export function resetBipartitePositions(state: RagState, width: number, height: number): RagState {
  const leftX = Math.max(110, Math.round(width * 0.28));
  const rightX = Math.min(Math.max(260, width - 110), Math.round(width * 0.72));
  const safeH = Math.max(300, height);

  const processes = state.processes.map((p, idx) => ({
    ...p,
    x: leftX,
    y: Math.round(((idx + 1) / (state.processes.length + 1)) * safeH),
  }));

  const resources = state.resources.map((r, idx) => ({
    ...r,
    x: rightX,
    y: Math.round(((idx + 1) / (state.resources.length + 1)) * safeH),
  }));

  return {
    ...state,
    processes,
    resources,
  };
}

export function addProcessToState(
  state: RagState,
  rawId: string,
  priority: number,
  width = 760,
  height = 440
): RagState {
  const id = rawId.trim().toUpperCase();
  if (!id) throw new Error('Process ID cannot be empty.');
  if (state.processes.some((p) => p.id === id) || state.resources.some((r) => r.id === id)) {
    throw new Error(`Node ID "${id}" already exists.`);
  }
  const clampedPrio = Math.max(1, Math.min(10, Math.round(priority)));
  const leftX = Math.max(110, Math.round(width * 0.28));
  const idx = state.processes.length;
  const y = Math.min(height - 60, 95 + idx * 96);

  return {
    ...state,
    processes: [...state.processes, { id, priority: clampedPrio, alive: true, x: leftX, y }],
    requests: { ...state.requests, [id]: [] },
    deadlockedNodeIds: [],
    deadlockedEdges: [],
  };
}

export function removeProcessFromState(state: RagState, processId: string): RagState {
  const processes = state.processes.filter((p) => p.id !== processId);
  const requests = { ...state.requests };
  delete requests[processId];

  const allocations: Record<string, string[]> = {};
  const resources = state.resources.map((res) => {
    const heldBy = state.allocations[res.id] || [];
    const remaining = heldBy.filter((pId) => pId !== processId);
    const releasedCount = heldBy.length - remaining.length;
    allocations[res.id] = remaining;
    return {
      ...res,
      availableInstances: Math.min(res.totalInstances, res.availableInstances + releasedCount),
    };
  });

  return {
    ...state,
    processes,
    resources,
    allocations,
    requests,
    deadlockedNodeIds: [],
    deadlockedEdges: [],
  };
}

export function addResourceToState(
  state: RagState,
  rawId: string,
  instances: number,
  width = 760,
  height = 440
): RagState {
  const id = rawId.trim().toUpperCase();
  if (!id) throw new Error('Resource ID cannot be empty.');
  if (state.resources.some((r) => r.id === id) || state.processes.some((p) => p.id === id)) {
    throw new Error(`Node ID "${id}" already exists.`);
  }
  const count = Math.max(1, Math.min(10, Math.round(instances)));
  const rightX = Math.min(Math.max(260, width - 110), Math.round(width * 0.72));
  const idx = state.resources.length;
  const y = Math.min(height - 60, 95 + idx * 96);

  return {
    ...state,
    resources: [
      ...state.resources,
      { id, totalInstances: count, availableInstances: count, x: rightX, y },
    ],
    allocations: { ...state.allocations, [id]: [] },
    deadlockedNodeIds: [],
    deadlockedEdges: [],
  };
}

export function removeResourceFromState(state: RagState, resourceId: string): RagState {
  const resources = state.resources.filter((r) => r.id !== resourceId);
  const allocations = { ...state.allocations };
  delete allocations[resourceId];

  const requests: Record<string, string[]> = {};
  for (const [pId, reqs] of Object.entries(state.requests)) {
    requests[pId] = reqs.filter((rId) => rId !== resourceId);
  }

  return {
    ...state,
    resources,
    allocations,
    requests,
    deadlockedNodeIds: [],
    deadlockedEdges: [],
  };
}

export function allocateResourceInState(
  state: RagState,
  resourceId: string,
  processId: string
): { next: RagState; ok: boolean } {
  const res = state.resources.find((r) => r.id === resourceId);
  const proc = state.processes.find((p) => p.id === processId);
  if (!res || !proc || res.availableInstances <= 0) {
    return { next: state, ok: false };
  }

  const resources = state.resources.map((r) =>
    r.id === resourceId ? { ...r, availableInstances: r.availableInstances - 1 } : r
  );
  const allocations = {
    ...state.allocations,
    [resourceId]: [...(state.allocations[resourceId] || []), processId],
  };
  const requests = {
    ...state.requests,
    [processId]: (state.requests[processId] || []).filter((rId) => rId !== resourceId),
  };

  return {
    ok: true,
    next: {
      ...state,
      resources,
      allocations,
      requests,
      deadlockedNodeIds: [],
      deadlockedEdges: [],
    },
  };
}

export function requestResourceInState(
  state: RagState,
  processId: string,
  resourceId: string
): RagState {
  const existing = state.requests[processId] || [];
  if (existing.includes(resourceId)) {
    return { ...state, deadlockedNodeIds: [], deadlockedEdges: [] };
  }
  return {
    ...state,
    requests: {
      ...state.requests,
      [processId]: [...existing, resourceId],
    },
    deadlockedNodeIds: [],
    deadlockedEdges: [],
  };
}

/**
 * Runs Depth-First Search (DFS) on the Resource Allocation Graph.
 * Throws DeadlockDetectedError containing the deadlocked processes if a cycle exists.
 */
export function detectDeadlockDFS(state: RagState): RagState {
  const adj: Record<string, string[]> = {};
  for (const p of state.processes) adj[p.id] = [];
  for (const r of state.resources) adj[r.id] = [];

  for (const [pId, reqs] of Object.entries(state.requests)) {
    if (!adj[pId]) continue;
    for (const rId of reqs) {
      if (adj[rId] && !adj[pId].includes(rId)) {
        adj[pId].push(rId);
      }
    }
  }

  for (const [rId, holders] of Object.entries(state.allocations)) {
    if (!adj[rId]) continue;
    for (const pId of holders) {
      if (adj[pId] && !adj[rId].includes(pId)) {
        adj[rId].push(pId);
      }
    }
  }

  const visited = new Set<string>();
  const onStack = new Set<string>();
  const path: string[] = [];
  const cycleNodeSet = new Set<string>();

  const dfs = (node: string) => {
    visited.add(node);
    onStack.add(node);
    path.push(node);

    for (const next of adj[node] || []) {
      if (!visited.has(next)) {
        dfs(next);
      } else if (onStack.has(next)) {
        const startIdx = path.indexOf(next);
        if (startIdx >= 0) {
          for (const n of path.slice(startIdx)) {
            cycleNodeSet.add(n);
          }
        }
      }
    }

    path.pop();
    onStack.delete(node);
  };

  for (const node of Object.keys(adj)) {
    if (!visited.has(node)) {
      dfs(node);
    }
  }

  const cycleNodeIds = Array.from(cycleNodeSet);
  if (cycleNodeIds.length > 0) {
    const cycleEdges: string[] = [];
    for (const u of cycleNodeIds) {
      for (const v of adj[u] || []) {
        if (cycleNodeSet.has(v)) {
          cycleEdges.push(`${u}->${v}`);
        }
      }
    }
    const deadlockedProcesses = state.processes.filter((p) => cycleNodeSet.has(p.id));
    throw new DeadlockDetectedError(
      `Deadlock cycle detected involving ${deadlockedProcesses.length} process(es).`,
      deadlockedProcesses,
      cycleNodeIds,
      cycleEdges
    );
  }

  return {
    ...state,
    deadlockedNodeIds: [],
    deadlockedEdges: [],
  };
}

export function resolveDeadlockInState(state: RagState): {
  next: RagState;
  victim: SimProcess | null;
} {
  try {
    const clean = detectDeadlockDFS(state);
    return { next: clean, victim: null };
  } catch (err) {
    if (err instanceof DeadlockDetectedError) {
      const sorted = [...err.deadlockedProcesses].sort((a, b) => a.priority - b.priority);
      const victim = sorted[0] ?? null;
      if (!victim) return { next: state, victim: null };
      const afterKill = removeProcessFromState(state, victim.id);
      return { next: afterKill, victim };
    }
    throw err;
  }
}
