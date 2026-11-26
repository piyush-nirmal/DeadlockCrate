import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  ArrowRight,
  Search,
  ShieldAlert,
  Play,
  Square,
  Download,
  Upload,
} from 'lucide-react';
import {
  RagState,
  DeadlockDetectedError,
  createInitialState,
  loadDeadlockPresetState,
  resetBipartitePositions,
  addProcessToState,
  removeProcessFromState,
  addResourceToState,
  removeResourceFromState,
  allocateResourceInState,
  requestResourceInState,
  detectDeadlockDFS,
  resolveDeadlockInState,
} from './engine/deadlockEngine';
import { RagCanvas } from './components/RagCanvas';
import { JavaSourceView } from './components/JavaSourceView';
import { RunGuideView } from './components/RunGuideView';

type ActiveTab = 'simulator' | 'java' | 'guide';

interface LogEntry {
  id: number;
  time: string;
  level: 'info' | 'warn' | 'alert' | 'thread';
  message: string;
}

function nowTime(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('simulator');
  const [rag, setRag] = useState<RagState>(() => createInitialState());

  const [newProcId, setNewProcId] = useState('P3');
  const [newProcPrio, setNewProcPrio] = useState(5);
  const [newResId, setNewResId] = useState('R3');
  const [newResInst, setNewResInst] = useState(1);

  const [selectedProc, setSelectedProc] = useState('P1');
  const [selectedRes, setSelectedRes] = useState('R1');
  const [formError, setFormError] = useState<string | null>(null);

  const [threadSimRunning, setThreadSimRunning] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([
    {
      id: 1,
      time: nowTime(),
      level: 'info',
      message: 'Initialized DeadlockCrate with circular-wait preset (P1 holds R1 & requests R2; P2 holds R2 & requests R1).',
    },
  ]);

  const logCounter = useRef(2);
  const logEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const ragRef = useRef(rag);
  ragRef.current = rag;

  const appendLog = (message: string, level: LogEntry['level'] = 'info') => {
    const id = logCounter.current++;
    setLogs((prev) => [...prev.slice(-120), { id, time: nowTime(), level, message }]);
  };

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [logs]);

  // Keep dropdown selections valid when nodes are added or removed
  useEffect(() => {
    if (rag.processes.length > 0 && !rag.processes.some((p) => p.id === selectedProc)) {
      setSelectedProc(rag.processes[0].id);
    }
    if (rag.resources.length > 0 && !rag.resources.some((r) => r.id === selectedRes)) {
      setSelectedRes(rag.resources[0].id);
    }
  }, [rag.processes, rag.resources, selectedProc, selectedRes]);

  // Multithreaded contention simulation mirror (wait / notifyAll behavior)
  useEffect(() => {
    if (!threadSimRunning) return;

    const timer = window.setInterval(() => {
      const current = ragRef.current;
      if (current.processes.length === 0 || current.resources.length === 0) {
        setThreadSimRunning(false);
        appendLog('[THREAD-SIM] Stopped: requires at least 1 process and 1 resource.', 'warn');
        return;
      }

      const proc = current.processes[Math.floor(Math.random() * current.processes.length)];
      const res = current.resources[Math.floor(Math.random() * current.resources.length)];

      if (res.availableInstances > 0) {
        const result = allocateResourceInState(current, res.id, proc.id);
        if (result.ok) {
          setRag(result.next);
          appendLog(`[THREAD ${proc.id}] Acquired monitor & instance of ${res.id}.`, 'thread');
        }
      } else {
        const next = requestResourceInState(current, proc.id, res.id);
        setRag(next);
        appendLog(`[THREAD ${proc.id}] ${res.id} busy (0 free) — waiting via wait().`, 'thread');
      }
    }, 1100);

    return () => window.clearInterval(timer);
  }, [threadSimRunning]);

  const handleLoadPreset = () => {
    setThreadSimRunning(false);
    setFormError(null);
    const preset = loadDeadlockPresetState();
    setRag(preset);
    setSelectedProc('P1');
    setSelectedRes('R1');
    setActiveTab('simulator');
    appendLog('Loaded Deadlock Preset: P1 (Prio 6) holds R1 -> requests R2; P2 (Prio 3) holds R2 -> requests R1.', 'info');
  };

  const handleAddProcess = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      const next = addProcessToState(rag, newProcId, newProcPrio);
      const added = next.processes[next.processes.length - 1];
      setRag(next);
      setSelectedProc(added.id);
      const nextNum = next.processes.length + 1;
      setNewProcId(`P${nextNum}`);
      appendLog(`Added Process ${added.id} (Priority ${added.priority}).`, 'info');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to add process.');
    }
  };

  const handleRemoveProcess = () => {
    if (!selectedProc) return;
    setFormError(null);
    setRag((prev) => removeProcessFromState(prev, selectedProc));
    appendLog(`Terminated Process ${selectedProc} and released all held resource instances.`, 'warn');
  };

  const handleAddResource = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      const next = addResourceToState(rag, newResId, newResInst);
      const added = next.resources[next.resources.length - 1];
      setRag(next);
      setSelectedRes(added.id);
      const nextNum = next.resources.length + 1;
      setNewResId(`R${nextNum}`);
      appendLog(`Added Resource ${added.id} (${added.totalInstances} instance(s)).`, 'info');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to add resource.');
    }
  };

  const handleRemoveResource = () => {
    if (!selectedRes) return;
    setFormError(null);
    setRag((prev) => removeResourceFromState(prev, selectedRes));
    appendLog(`Removed Resource ${selectedRes}.`, 'warn');
  };

  const handleAllocate = () => {
    if (!selectedProc || !selectedRes) return;
    setFormError(null);
    const { next, ok } = allocateResourceInState(rag, selectedRes, selectedProc);
    if (ok) {
      setRag(next);
      appendLog(`Allocated ${selectedRes} -> ${selectedProc}.`, 'info');
    } else {
      setFormError(`Resource ${selectedRes} has 0 available instances.`);
      appendLog(`Allocation blocked: ${selectedRes} has 0 available instances.`, 'warn');
    }
  };

  const handleRequest = () => {
    if (!selectedProc || !selectedRes) return;
    setFormError(null);
    setRag((prev) => requestResourceInState(prev, selectedProc, selectedRes));
    appendLog(`Process ${selectedProc} requested Resource ${selectedRes} (${selectedProc} -> ${selectedRes}).`, 'info');
  };

  const handleDetectDeadlock = () => {
    setFormError(null);
    try {
      const clean = detectDeadlockDFS(rag);
      setRag(clean);
      appendLog('[DFS] No cycle detected. Resource Allocation Graph is deadlock-free.', 'info');
    } catch (err) {
      if (err instanceof DeadlockDetectedError) {
        setRag((prev) => ({
          ...prev,
          deadlockedNodeIds: err.cycleNodeIds,
          deadlockedEdges: err.cycleEdges,
        }));
        const procSummary = err.deadlockedProcesses
          .map((p) => `${p.id} (Prio ${p.priority})`)
          .join(', ');
        appendLog(
          `[DeadlockDetectedException] ${err.message} Deadlocked: ${procSummary}.`,
          'alert'
        );
      }
    }
  };

  const handleResolveDeadlock = () => {
    setFormError(null);
    const { next, victim } = resolveDeadlockInState(rag);
    if (!victim) {
      setRag(next);
      appendLog('Resolve Deadlock: no cycle found to resolve.', 'info');
      return;
    }
    setRag(next);
    appendLog(
      `Resolved Deadlock: terminated lowest-priority process ${victim.id} (Prio ${victim.priority}) and notified waiting threads.`,
      'warn'
    );
  };

  const handleToggleThreads = () => {
    setFormError(null);
    if (threadSimRunning) {
      setThreadSimRunning(false);
      appendLog('[THREAD-SIM] Stopped all competing process threads.', 'info');
    } else {
      if (rag.processes.length === 0 || rag.resources.length === 0) {
        setFormError('Add at least 1 process and 1 resource before starting Thread Simulation.');
        return;
      }
      setThreadSimRunning(true);
      appendLog(
        `[THREAD-SIM] Started ${rag.processes.length} worker threads competing on synchronized resource monitors.`,
        'thread'
      );
    }
  };

  const handleSaveSnapshot = () => {
    const payload = JSON.stringify(rag, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'deadlockcrate_snapshot.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    appendLog('Exported RAG snapshot to deadlockcrate_snapshot.json.', 'info');
  };

  const handleLoadSnapshotFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as RagState;
        if (!Array.isArray(parsed.processes) || !Array.isArray(parsed.resources)) {
          throw new Error('Invalid snapshot structure.');
        }
        setThreadSimRunning(false);
        setRag(parsed);
        appendLog(`Loaded snapshot from ${file.name}.`, 'info');
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Failed to parse snapshot JSON.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleMoveNode = (nodeId: string, isProcess: boolean, x: number, y: number) => {
    setRag((prev) => ({
      ...prev,
      processes: isProcess
        ? prev.processes.map((p) => (p.id === nodeId ? { ...p, x, y } : p))
        : prev.processes,
      resources: !isProcess
        ? prev.resources.map((r) => (r.id === nodeId ? { ...r, x, y } : r))
        : prev.resources,
    }));
  };

  const handleResetLayout = (width: number, height: number) => {
    setRag((prev) => resetBipartitePositions(prev, width, height));
    appendLog('Reset nodes to bipartite layout (Processes left, Resources right).', 'info');
  };

  const handleClearGraph = () => {
    setThreadSimRunning(false);
    setRag({
      processes: [],
      resources: [],
      allocations: {},
      requests: {},
      deadlockedNodeIds: [],
      deadlockedEdges: [],
    });
    appendLog('Cleared all processes, resources, and edges.', 'info');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Three-Zone Top Bar Contract */}
      <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-6 py-3.5">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-8">
          <a
            href="#simulator"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('simulator');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            DeadlockCrate
          </a>

          <nav className="flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveTab('simulator')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
                activeTab === 'simulator'
                  ? 'text-slate-900 border-b-2 border-sky-600'
                  : 'hover:text-slate-900'
              }`}
            >
              Simulator
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('java')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
                activeTab === 'java'
                  ? 'text-slate-900 border-b-2 border-sky-600'
                  : 'hover:text-slate-900'
              }`}
            >
              Java Source
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('guide')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
                activeTab === 'guide'
                  ? 'text-slate-900 border-b-2 border-sky-600'
                  : 'hover:text-slate-900'
              }`}
            >
              Run Guide
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleLoadPreset}
              className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Load Deadlock Preset
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      {activeTab === 'simulator' && (
        <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 flex flex-col gap-4">
          {/* WEST + CENTER (Swing BorderLayout Mirror) */}
          <div className="flex flex-col lg:flex-row gap-4 flex-1 items-stretch">
            {/* WEST Control Deck */}
            <aside className="w-full lg:w-[330px] shrink-0 bg-white border border-slate-200 rounded-xl p-4 flex flex-col gap-4">
              {formError && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {formError}
                </div>
              )}

              {/* 1. Process Management */}
              <form onSubmit={handleAddProcess} className="space-y-2.5 pb-3 border-b border-slate-100">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-slate-900">Process Management</h2>
                  <span className="text-xs text-slate-500 font-mono tabular-nums">
                    {rag.processes.length} active
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs text-slate-600 flex flex-col gap-1">
                    Process ID
                    <input
                      type="text"
                      value={newProcId}
                      onChange={(e) => setNewProcId(e.target.value)}
                      maxLength={8}
                      className="px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </label>
                  <label className="text-xs text-slate-600 flex flex-col gap-1">
                    Priority (1–10)
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={newProcPrio}
                      onChange={(e) => setNewProcPrio(Number(e.target.value))}
                      className="px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Process
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveProcess}
                    disabled={rag.processes.length === 0}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove {selectedProc || '—'}
                  </button>
                </div>
              </form>

              {/* 2. Resource Management */}
              <form onSubmit={handleAddResource} className="space-y-2.5 pb-3 border-b border-slate-100">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-slate-900">Resource Management</h2>
                  <span className="text-xs text-slate-500 font-mono tabular-nums">
                    {rag.resources.length} total
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs text-slate-600 flex flex-col gap-1">
                    Resource ID
                    <input
                      type="text"
                      value={newResId}
                      onChange={(e) => setNewResId(e.target.value)}
                      maxLength={8}
                      className="px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </label>
                  <label className="text-xs text-slate-600 flex flex-col gap-1">
                    Instances
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={newResInst}
                      onChange={(e) => setNewResInst(Number(e.target.value))}
                      className="px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Resource
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveResource}
                    disabled={rag.resources.length === 0}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove {selectedRes || '—'}
                  </button>
                </div>
              </form>

              {/* 3. Allocation & Request Edges */}
              <div className="space-y-2.5 pb-3 border-b border-slate-100">
                <h2 className="text-xs font-semibold text-slate-900">Allocation & Request Edges</h2>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs text-slate-600 flex flex-col gap-1">
                    Process
                    <select
                      value={selectedProc}
                      onChange={(e) => setSelectedProc(e.target.value)}
                      className="px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    >
                      {rag.processes.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.id} (P{p.priority})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs text-slate-600 flex flex-col gap-1">
                    Resource
                    <select
                      value={selectedRes}
                      onChange={(e) => setSelectedRes(e.target.value)}
                      className="px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    >
                      {rag.resources.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.id} ({r.availableInstances}/{r.totalInstances})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleAllocate}
                    disabled={rag.processes.length === 0 || rag.resources.length === 0}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200 hover:bg-sky-100 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Allocate <ArrowRight className="w-3 h-3" /> P
                  </button>
                  <button
                    type="button"
                    onClick={handleRequest}
                    disabled={rag.processes.length === 0 || rag.resources.length === 0}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Request <ArrowRight className="w-3 h-3" /> R
                  </button>
                </div>
              </div>

              {/* 4. Detection, Recovery & Snapshots */}
              <div className="space-y-2">
                <h2 className="text-xs font-semibold text-slate-900">Detection, Recovery & Snapshots</h2>
                <button
                  type="button"
                  onClick={handleDetectDeadlock}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  Detect Deadlock (DFS)
                </button>
                <button
                  type="button"
                  onClick={handleResolveDeadlock}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Resolve Deadlock
                </button>
                <button
                  type="button"
                  onClick={handleToggleThreads}
                  className={`w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    threadSimRunning
                      ? 'text-amber-900 bg-amber-100 border-amber-300 hover:bg-amber-200'
                      : 'text-slate-700 bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {threadSimRunning ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {threadSimRunning ? 'Stop Thread Simulation' : 'Run Thread Simulation'}
                </button>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleSaveSnapshot}
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Save Snapshot
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Load Snapshot
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleLoadSnapshotFile}
                    className="hidden"
                  />
                </div>
              </div>
            </aside>

            {/* CENTER Graph Canvas */}
            <section className="flex-1 min-h-[460px]">
              <RagCanvas
                state={rag}
                onMoveNode={handleMoveNode}
                onResetLayout={handleResetLayout}
                onClearGraph={handleClearGraph}
              />
            </section>
          </div>

          {/* SOUTH Event Log Drawer */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2 border-b border-slate-200 bg-slate-50">
              <span className="text-xs font-semibold text-slate-800">
                Simulation & Deadlock Event Log
              </span>
              <button
                type="button"
                onClick={() => setLogs([])}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Clear Log
              </button>
            </div>
            <div className="h-36 overflow-y-auto px-4 py-2.5 font-mono text-xs space-y-1 bg-slate-950 text-slate-200">
              {logs.length === 0 ? (
                <div className="text-slate-500">No events logged yet.</div>
              ) : (
                logs.map((entry) => (
                  <div
                    key={entry.id}
                    className={`leading-relaxed ${
                      entry.level === 'alert'
                        ? 'text-red-400 font-semibold'
                        : entry.level === 'warn'
                          ? 'text-amber-300'
                          : entry.level === 'thread'
                            ? 'text-sky-300'
                            : 'text-slate-200'
                    }`}
                  >
                    <span className="text-slate-500 tabular-nums mr-2">[{entry.time}]</span>
                    <span>{entry.message}</span>
                  </div>
                ))
              )}
              <div ref={logEndRef} />
            </div>
          </section>
        </main>
      )}

      {activeTab === 'java' && <JavaSourceView />}
      {activeTab === 'guide' && <RunGuideView />}
    </div>
  );
}
