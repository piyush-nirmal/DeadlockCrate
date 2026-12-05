import React, { useEffect, useRef, useState } from 'react';

interface SimProcess { id: string; priority: number; x: number; y: number; }
interface SimResource { id: string; total: number; available: number; x: number; y: number; }
interface RagState {
  processes: SimProcess[];
  resources: SimResource[];
  allocations: Record<string, string[]>;
  requests: Record<string, string[]>;
  deadNodes: string[];
  deadEdges: string[];
}

function createPreset(): RagState {
  return {
    processes: [
      { id: 'P1', priority: 6, x: 210, y: 145 },
      { id: 'P2', priority: 3, x: 210, y: 295 },
    ],
    resources: [
      { id: 'R1', total: 1, available: 0, x: 540, y: 145 },
      { id: 'R2', total: 1, available: 0, x: 540, y: 295 },
    ],
    allocations: { R1: ['P1'], R2: ['P2'] },
    requests: { P1: ['R2'], P2: ['R1'] },
    deadNodes: [],
    deadEdges: [],
  };
}

function findDeadlockCycle(state: RagState): { deadNodes: string[]; deadEdges: string[]; deadProcs: string[] } {
  const graph: Record<string, string[]> = {};
  state.processes.forEach((p) => { graph[p.id] = [...(state.requests[p.id] || [])]; });
  state.resources.forEach((r) => { graph[r.id] = [...(state.allocations[r.id] || [])]; });

  const visited = new Set<string>();
  const inStack = new Set<string>();
  const path: string[] = [];
  const deadNodeSet = new Set<string>();

  const dfs = (node: string) => {
    visited.add(node);
    inStack.add(node);
    path.push(node);
    for (const next of graph[node] || []) {
      if (!visited.has(next)) dfs(next);
      else if (inStack.has(next)) {
        path.slice(path.indexOf(next)).forEach((n) => deadNodeSet.add(n));
      }
    }
    path.pop();
    inStack.delete(node);
  };

  Object.keys(graph).forEach((n) => { if (!visited.has(n)) dfs(n); });
  const deadNodes = Array.from(deadNodeSet);
  const deadEdges: string[] = [];
  deadNodes.forEach((u) => {
    (graph[u] || []).forEach((v) => { if (deadNodeSet.has(v)) deadEdges.push(`${u}->${v}`); });
  });
  const deadProcs = state.processes.filter((p) => deadNodeSet.has(p.id)).map((p) => p.id);
  return { deadNodes, deadEdges, deadProcs };
}

export default function App() {
  const [rag, setRag] = useState<RagState>(createPreset);
  const [procId, setProcId] = useState('P3');
  const [procPrio, setProcPrio] = useState(5);
  const [resId, setResId] = useState('R3');
  const [resInst, setResInst] = useState(1);
  const [selProc, setSelProc] = useState('P1');
  const [selRes, setSelRes] = useState('R1');
  const [threadsOn, setThreadsOn] = useState(false);
  const [logs, setLogs] = useState<string[]>([
    `[${new Date().toTimeString().slice(0, 8)}] Loaded deadlock preset (P1 holds R1 & requests R2; P2 holds R2 & requests R1).`,
  ]);
  const [dragging, setDragging] = useState<{ id: string; isProc: boolean } | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const logEndRef = useRef<HTMLDivElement | null>(null);
  const ragRef = useRef(rag);
  ragRef.current = rag;

  const addLog = (msg: string) => {
    const time = new Date().toTimeString().slice(0, 8);
    setLogs((prev) => [...prev.slice(-60), `[${time}] ${msg}`]);
  };

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [logs]);

  // Keep dropdown selections valid or empty when all items are removed
  useEffect(() => {
    if (rag.processes.length === 0) {
      if (selProc !== '') setSelProc('');
    } else if (!rag.processes.some((p) => p.id === selProc)) {
      setSelProc(rag.processes[0].id);
    }

    if (rag.resources.length === 0) {
      if (selRes !== '') setSelRes('');
    } else if (!rag.resources.some((r) => r.id === selRes)) {
      setSelRes(rag.resources[0].id);
    }
  }, [rag.processes, rag.resources, selProc, selRes]);

  useEffect(() => {
    if (!threadsOn) return;
    const timer = window.setInterval(() => {
      const cur = ragRef.current;
      if (!cur.processes.length || !cur.resources.length) {
        setThreadsOn(false);
        return;
      }
      const p = cur.processes[Math.floor(Math.random() * cur.processes.length)];
      const r = cur.resources[Math.floor(Math.random() * cur.resources.length)];
      if (r.available > 0) {
        setRag((prev) => ({
          ...prev,
          resources: prev.resources.map((x) => (x.id === r.id ? { ...x, available: x.available - 1 } : x)),
          allocations: { ...prev.allocations, [r.id]: [...(prev.allocations[r.id] || []), p.id] },
          requests: { ...prev.requests, [p.id]: (prev.requests[p.id] || []).filter((id) => id !== r.id) },
          deadNodes: [],
          deadEdges: [],
        }));
        addLog(`[THREAD ${p.id}] Acquired ${r.id}`);
      } else {
        setRag((prev) => {
          const reqs = prev.requests[p.id] || [];
          if (reqs.includes(r.id)) return prev;
          return { ...prev, requests: { ...prev.requests, [p.id]: [...reqs, r.id] }, deadNodes: [], deadEdges: [] };
        });
        addLog(`[THREAD ${p.id}] Waiting on ${r.id} via wait()`);
      }
    }, 1100);
    return () => window.clearInterval(timer);
  }, [threadsOn]);

  const addProcess = (e: React.FormEvent) => {
    e.preventDefault();
    const id = procId.trim().toUpperCase();
    if (!id || rag.processes.some((p) => p.id === id)) return addLog('Process ID must be unique and non-empty.');
    const prio = Math.max(1, Math.min(10, procPrio));
    setRag((prev) => ({
      ...prev,
      processes: [...prev.processes, { id, priority: prio, x: 210, y: 90 + prev.processes.length * 90 }],
      requests: { ...prev.requests, [id]: [] },
      deadNodes: [],
      deadEdges: [],
    }));
    setSelProc(id);
    setProcId(`P${rag.processes.length + 2}`);
    addLog(`Added Process ${id} (Priority ${prio})`);
  };

  const removeProcess = (id: string) => {
    if (!id) return;
    setRag((prev) => {
      const nextAlloc: Record<string, string[]> = {};
      const nextRes = prev.resources.map((r) => {
        const kept = (prev.allocations[r.id] || []).filter((pId) => pId !== id);
        const freed = (prev.allocations[r.id] || []).length - kept.length;
        nextAlloc[r.id] = kept;
        return { ...r, available: Math.min(r.total, r.available + freed) };
      });
      const nextReq = { ...prev.requests };
      delete nextReq[id];
      return {
        ...prev,
        processes: prev.processes.filter((p) => p.id !== id),
        resources: nextRes,
        allocations: nextAlloc,
        requests: nextReq,
        deadNodes: [],
        deadEdges: [],
      };
    });
  };

  const addResource = (e: React.FormEvent) => {
    e.preventDefault();
    const id = resId.trim().toUpperCase();
    if (!id || rag.resources.some((r) => r.id === id)) return addLog('Resource ID must be unique and non-empty.');
    const total = Math.max(1, Math.min(10, resInst));
    setRag((prev) => ({
      ...prev,
      resources: [...prev.resources, { id, total, available: total, x: 540, y: 90 + prev.resources.length * 90 }],
      allocations: { ...prev.allocations, [id]: [] },
      deadNodes: [],
      deadEdges: [],
    }));
    setSelRes(id);
    setResId(`R${rag.resources.length + 2}`);
    addLog(`Added Resource ${id} (${total} instance${total > 1 ? 's' : ''})`);
  };

  const removeResource = (id: string) => {
    if (!id) return;
    setRag((prev) => {
      const nextAlloc = { ...prev.allocations };
      delete nextAlloc[id];
      const nextReq: Record<string, string[]> = {};
      Object.entries(prev.requests).forEach(([pId, list]) => { nextReq[pId] = list.filter((r) => r !== id); });
      return {
        ...prev,
        resources: prev.resources.filter((r) => r.id !== id),
        allocations: nextAlloc,
        requests: nextReq,
        deadNodes: [],
        deadEdges: [],
      };
    });
    addLog(`Removed Resource ${id}`);
  };

  const allocate = () => {
    if (!selProc || !selRes) return;
    const res = rag.resources.find((r) => r.id === selRes);
    if (!res || res.available <= 0) return addLog(`Allocation failed: ${selRes} has 0 free instances.`);
    setRag((prev) => ({
      ...prev,
      resources: prev.resources.map((r) => (r.id === selRes ? { ...r, available: r.available - 1 } : r)),
      allocations: { ...prev.allocations, [selRes]: [...(prev.allocations[selRes] || []), selProc] },
      requests: { ...prev.requests, [selProc]: (prev.requests[selProc] || []).filter((id) => id !== selRes) },
      deadNodes: [],
      deadEdges: [],
    }));
    addLog(`Allocated ${selRes} -> ${selProc}`);
  };

  const request = () => {
    if (!selProc || !selRes) return;
    setRag((prev) => {
      const reqs = prev.requests[selProc] || [];
      if (reqs.includes(selRes)) return prev;
      return { ...prev, requests: { ...prev.requests, [selProc]: [...reqs, selRes] }, deadNodes: [], deadEdges: [] };
    });
    addLog(`${selProc} requested ${selRes}`);
  };

  const detectDeadlock = () => {
    const { deadNodes, deadEdges, deadProcs } = findDeadlockCycle(rag);
    setRag((prev) => ({ ...prev, deadNodes, deadEdges }));
    if (deadProcs.length > 0) addLog(`[ALERT] DeadlockDetectedException: cycle involving ${deadProcs.join(', ')}`);
    else addLog('[DFS] System is deadlock-free.');
  };

  const resolveDeadlock = () => {
    const { deadProcs } = findDeadlockCycle(rag);
    if (!deadProcs.length) return addLog('No deadlock found to resolve.');
    const victim = rag.processes.filter((p) => deadProcs.includes(p.id)).sort((a, b) => a.priority - b.priority)[0];
    if (!victim) return;
    removeProcess(victim.id);
    addLog(`Resolved: terminated lowest-priority process ${victim.id} (Priority ${victim.priority}) and freed its resources.`);
  };

  const resetLayout = () => {
    const h = svgRef.current?.getBoundingClientRect().height || 420;
    const w = svgRef.current?.getBoundingClientRect().width || 740;
    setRag((prev) => ({
      ...prev,
      processes: prev.processes.map((p, i) => ({ ...p, x: Math.round(w * 0.27), y: Math.round(((i + 1) * h) / (prev.processes.length + 1)) })),
      resources: prev.resources.map((r, i) => ({ ...r, x: Math.round(w * 0.73), y: Math.round(((i + 1) * h) / (prev.resources.length + 1)) })),
    }));
  };

  const downloadFile = (name: string, content: string) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
    a.download = name;
    a.click();
  };

  const procMap = new Map(rag.processes.map((p) => [p.id, p]));
  const resMap = new Map(rag.resources.map((r) => [r.id, r]));

  const drawEdge = (
    key: string,
    from: { x: number; y: number },
    to: { x: number; y: number },
    dashed: boolean,
    dead: boolean,
    label: string,
    offset: number
  ) => {
    const dx = to.x - from.x, dy = to.y - from.y, dist = Math.hypot(dx, dy);
    if (dist < 1) return null;
    const ux = dx / dist, uy = dy / dist;
    const ox = -uy * offset, oy = ux * offset;
    const sx = from.x + ux * 28 + ox, sy = from.y + uy * 28 + oy;
    const ex = to.x - ux * 35 + ox, ey = to.y - uy * 35 + oy;
    const lx = (sx + ex) / 2, ly = (sy + ey) / 2;
    const color = dead ? '#DC2626' : dashed ? '#D97706' : '#0284C7';

    return (
      <g key={key}>
        <line
          x1={sx} y1={sy} x2={ex} y2={ey}
          stroke={color} strokeWidth={2.1}
          strokeDasharray={dashed ? '6 4' : undefined}
          markerEnd={`url(#${dead ? 'arr-dead' : dashed ? 'arr-req' : 'arr-alloc'})`}
        />
        <rect
          x={lx - 20} y={ly - 9} width={40} height={16} rx={3}
          fill="#FFFFFF" stroke={dead ? '#FCA5A5' : '#E2E8F0'} strokeWidth={1}
        />
        <text x={lx} y={ly + 2} textAnchor="middle" className="font-mono text-[9px] font-semibold select-none" fill={color}>
          {label}
        </text>
      </g>
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 text-slate-900">
      <header className="bg-white border-b border-slate-200 px-6">
        <div className="max-w-[1360px] mx-auto h-14 flex items-center justify-between gap-8">
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            DeadlockCrate
          </span>
          <span className="text-xs text-slate-500 hidden sm:inline">
            OS Deadlock Simulator · Resource Allocation Graph
          </span>
          <button
            type="button"
            onClick={() => {
              setThreadsOn(false);
              setRag(createPreset());
              setSelProc('P1');
              setSelRes('R1');
              addLog('Loaded deadlock preset (P1 holds R1 & requests R2; P2 holds R2 & requests R1).');
            }}
            className="px-4 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
          >
            Load Deadlock Preset
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[1360px] w-full mx-auto p-4 flex flex-col gap-3">
          <div className="flex flex-col lg:flex-row gap-3 flex-1 items-stretch">
            {/* WEST Control Panel */}
            <aside className="w-full lg:w-[300px] shrink-0 bg-white border border-slate-200 rounded-lg p-4 space-y-4 text-xs">
              <form onSubmit={addProcess} className="space-y-2.5 pb-3.5 border-b border-slate-200">
                <div className="font-semibold text-slate-900">Processes</div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1 text-slate-600">
                    Process ID
                    <input
                      value={procId}
                      onChange={(e) => setProcId(e.target.value)}
                      maxLength={8}
                      className="px-2.5 py-1.5 border border-slate-300 rounded-md font-mono text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-slate-600">
                    Priority (1–10)
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={procPrio}
                      onChange={(e) => setProcPrio(Number(e.target.value))}
                      className="px-2.5 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button type="submit" className="py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-md font-medium cursor-pointer">
                    Add Process
                  </button>
                  <button
                    type="button"
                    disabled={!selProc}
                    onClick={() => { removeProcess(selProc); addLog(`Removed Process ${selProc}`); }}
                    className="py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 rounded-md font-medium cursor-pointer"
                  >
                    {selProc ? `Remove ${selProc}` : 'Remove'}
                  </button>
                </div>
              </form>

              <form onSubmit={addResource} className="space-y-2.5 pb-3.5 border-b border-slate-200">
                <div className="font-semibold text-slate-900">Resources</div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1 text-slate-600">
                    Resource ID
                    <input
                      value={resId}
                      onChange={(e) => setResId(e.target.value)}
                      maxLength={8}
                      className="px-2.5 py-1.5 border border-slate-300 rounded-md font-mono text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-slate-600">
                    Instances
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={resInst}
                      onChange={(e) => setResInst(Number(e.target.value))}
                      className="px-2.5 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button type="submit" className="py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-md font-medium cursor-pointer">
                    Add Resource
                  </button>
                  <button
                    type="button"
                    disabled={!selRes}
                    onClick={() => removeResource(selRes)}
                    className="py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 rounded-md font-medium cursor-pointer"
                  >
                    {selRes ? `Remove ${selRes}` : 'Remove'}
                  </button>
                </div>
              </form>

              <div className="space-y-2.5 pb-3.5 border-b border-slate-200">
                <div className="font-semibold text-slate-900">Allocation &amp; Request</div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1 text-slate-600">
                    Process
                    <select
                      value={selProc}
                      disabled={rag.processes.length === 0}
                      onChange={(e) => setSelProc(e.target.value)}
                      className="px-2 py-1.5 border border-slate-300 rounded-md font-mono bg-white disabled:bg-slate-100"
                    >
                      {rag.processes.length === 0 ? (
                        <option value="">None</option>
                      ) : (
                        rag.processes.map((p) => <option key={p.id} value={p.id}>{p.id} (P{p.priority})</option>)
                      )}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-slate-600">
                    Resource
                    <select
                      value={selRes}
                      disabled={rag.resources.length === 0}
                      onChange={(e) => setSelRes(e.target.value)}
                      className="px-2 py-1.5 border border-slate-300 rounded-md font-mono bg-white disabled:bg-slate-100"
                    >
                      {rag.resources.length === 0 ? (
                        <option value="">None</option>
                      ) : (
                        rag.resources.map((r) => <option key={r.id} value={r.id}>{r.id} ({r.available}/{r.total})</option>)
                      )}
                    </select>
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!selProc || !selRes}
                    onClick={allocate}
                    className="py-1.5 bg-sky-50 hover:bg-sky-100 disabled:opacity-40 text-sky-800 border border-sky-200 rounded-md font-medium cursor-pointer"
                  >
                    Allocate (R → P)
                  </button>
                  <button
                    type="button"
                    disabled={!selProc || !selRes}
                    onClick={request}
                    className="py-1.5 bg-amber-50 hover:bg-amber-100 disabled:opacity-40 text-amber-800 border border-amber-200 rounded-md font-medium cursor-pointer"
                  >
                    Request (P → R)
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <button type="button" onClick={detectDeadlock} className="w-full py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-md font-semibold cursor-pointer">
                  Detect Deadlock (DFS)
                </button>
                <button type="button" onClick={resolveDeadlock} className="w-full py-2 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-md font-semibold cursor-pointer">
                  Resolve Deadlock
                </button>
                <button
                  type="button"
                  onClick={() => setThreadsOn((v) => !v)}
                  className={`w-full py-2 rounded-md font-medium border cursor-pointer ${
                    threadsOn ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                  }`}
                >
                  {threadsOn ? 'Stop Thread Simulation' : 'Run Thread Simulation'}
                </button>
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button type="button" onClick={() => downloadFile('snapshot.json', JSON.stringify(rag, null, 2))} className="py-1.5 border border-slate-300 hover:bg-slate-50 rounded-md font-medium cursor-pointer">
                    Save Snapshot
                  </button>
                  <button type="button" onClick={() => fileRef.current?.click()} className="py-1.5 border border-slate-300 hover:bg-slate-50 rounded-md font-medium cursor-pointer">
                    Load Snapshot
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      f.text().then((txt) => {
                        setRag(JSON.parse(txt));
                        addLog(`Loaded ${f.name}`);
                      });
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>
            </aside>

            {/* CENTER Graph Panel */}
            <section className="flex-1 bg-white border border-slate-200 rounded-lg flex flex-col overflow-hidden min-h-[430px]">
              <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between text-xs bg-white">
                <span className={`font-semibold ${rag.deadNodes.length ? 'text-red-600' : 'text-slate-900'}`}>
                  {rag.deadNodes.length
                    ? `DEADLOCK DETECTED: ${rag.deadNodes.join(', ')}`
                    : 'Resource Allocation Graph · Drag nodes to rearrange'}
                </span>
                <button type="button" onClick={resetLayout} className="px-2.5 py-1 border border-slate-200 bg-slate-50 hover:bg-slate-100 rounded-md text-slate-700 cursor-pointer">
                  Reset Layout
                </button>
              </div>
              <div className="relative flex-1 bg-slate-50">
                <svg
                  ref={svgRef}
                  className="w-full h-full touch-none select-none"
                  onPointerMove={(e) => {
                    if (!dragging || !svgRef.current) return;
                    const r = svgRef.current.getBoundingClientRect();
                    const x = Math.max(42, Math.min(r.width - 42, e.clientX - r.left));
                    const y = Math.max(42, Math.min(r.height - 42, e.clientY - r.top));
                    setRag((prev) => ({
                      ...prev,
                      processes: dragging.isProc ? prev.processes.map((p) => (p.id === dragging.id ? { ...p, x, y } : p)) : prev.processes,
                      resources: !dragging.isProc ? prev.resources.map((res) => (res.id === dragging.id ? { ...res, x, y } : res)) : prev.resources,
                    }));
                  }}
                  onPointerUp={() => setDragging(null)}
                  onPointerLeave={() => setDragging(null)}
                >
                  <defs>
                    <pattern id="rag-dots" width="24" height="24" patternUnits="userSpaceOnUse">
                      <circle cx="12" cy="12" r="1" fill="#CBD5E1" />
                    </pattern>
                    <marker id="arr-alloc" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 1 L10 5 L0 9z" fill="#0284C7" /></marker>
                    <marker id="arr-req" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 1 L10 5 L0 9z" fill="#D97706" /></marker>
                    <marker id="arr-dead" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 1 L10 5 L0 9z" fill="#DC2626" /></marker>
                  </defs>

                  <rect width="100%" height="100%" fill="url(#rag-dots)" />

                  {Object.entries(rag.allocations).map(([rId, pList]) =>
                    pList.map((pId, idx) => {
                      const r = resMap.get(rId), p = procMap.get(pId);
                      return r && p ? drawEdge(`a-${rId}-${pId}-${idx}`, r, p, false, rag.deadEdges.includes(`${rId}->${pId}`), 'ALLOC', -12) : null;
                    })
                  )}
                  {Object.entries(rag.requests).map(([pId, rList]) =>
                    rList.map((rId) => {
                      const p = procMap.get(pId), r = resMap.get(rId);
                      return p && r ? drawEdge(`q-${pId}-${rId}`, p, r, true, rag.deadEdges.includes(`${pId}->${rId}`), 'REQ', 12) : null;
                    })
                  )}

                  {rag.processes.map((p) => {
                    const dead = rag.deadNodes.includes(p.id);
                    return (
                      <g key={p.id} transform={`translate(${p.x},${p.y})`} className="cursor-grab active:cursor-grabbing" onPointerDown={() => setDragging({ id: p.id, isProc: true })}>
                        <circle r={28} fill={dead ? '#FEE2E2' : '#FFFFFF'} stroke={dead ? '#DC2626' : '#0F172A'} strokeWidth={2.2} />
                        <text y={-2} textAnchor="middle" className="text-xs font-bold">{p.id}</text>
                        <text y={14} textAnchor="middle" className="font-mono text-[11px] tabular-nums" fill={dead ? '#B91C1C' : '#475569'}>P{p.priority}</text>
                      </g>
                    );
                  })}
                  {rag.resources.map((r) => {
                    const dead = rag.deadNodes.includes(r.id);
                    return (
                      <g key={r.id} transform={`translate(${r.x},${r.y})`} className="cursor-grab active:cursor-grabbing" onPointerDown={() => setDragging({ id: r.id, isProc: false })}>
                        <rect x={-28} y={-28} width={56} height={56} rx={6} fill={dead ? '#FEE2E2' : '#EFF6FF'} stroke={dead ? '#DC2626' : '#0284C7'} strokeWidth={2.2} />
                        <text y={-2} textAnchor="middle" className="text-xs font-bold">{r.id}</text>
                        <text y={14} textAnchor="middle" className="font-mono text-[11px] tabular-nums" fill={dead ? '#B91C1C' : '#475569'}>{r.available}/{r.total}</text>
                      </g>
                    );
                  })}
                </svg>

                {rag.processes.length === 0 && rag.resources.length === 0 && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-xs text-slate-500">
                    Graph is empty. Add nodes on the left or click Load Deadlock Preset.
                  </div>
                )}
              </div>
              <div className="px-4 py-2 border-t border-slate-200 text-xs text-slate-600 bg-white">
                Circle = Process · Square = Resource · Solid Blue = Allocated · Dashed Amber = Request · Red = Deadlock
              </div>
            </section>
          </div>

          {/* SOUTH Event Log (cohesive light engineering style) */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-1.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">Event Log</span>
              <button type="button" onClick={() => setLogs([])} className="text-slate-500 hover:text-slate-900 cursor-pointer">
                Clear
              </button>
            </div>
            <div className="p-3 font-mono text-xs h-32 overflow-y-auto space-y-1 text-slate-800 bg-white">
              {logs.length === 0 ? (
                <div className="text-slate-400">No events logged.</div>
              ) : (
                logs.map((line, i) => (
                  <div
                    key={i}
                    className={
                      line.includes('[ALERT]')
                        ? 'text-red-700 font-medium'
                        : line.includes('[THREAD')
                          ? 'text-sky-700'
                          : 'text-slate-700'
                    }
                  >
                    {line}
                  </div>
                ))
              )}
              <div ref={logEndRef} />
            </div>
          </section>
        </main>
    </div>
  );
}
