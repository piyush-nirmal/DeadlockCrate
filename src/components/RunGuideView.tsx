import React, { useState } from 'react';
import { Copy, Check, Terminal } from 'lucide-react';

export const RunGuideView: React.FC = () => {
  const [copiedCmd, setCopiedCmd] = useState(false);
  const runCmd = 'cd java && javac *.java && java MainApp';

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(runCmd);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // Ignore clipboard block
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-6 py-8 space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">
          Compiling & Running DeadlockCrate Locally
        </h1>
        <p className="text-sm text-slate-600 mt-1.5 max-w-2xl">
          All five Java classes reside in the default package under the <span className="font-mono text-slate-800">java/</span> directory and require only a standard JDK (Java 11 or newer).
        </p>
      </div>

      {/* Terminal Command Box */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Terminal className="w-4 h-4 text-sky-600" />
            Terminal Build & Launch Commands
          </div>
          <button
            type="button"
            onClick={copyCommand}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedCmd ? <Check className="w-3.5 h-3.5 text-sky-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedCmd ? 'Copied' : 'Copy Command'}
          </button>
        </div>
        <pre className="bg-slate-950 text-slate-100 font-mono text-sm px-4 py-3 rounded-lg overflow-x-auto">
          {runCmd}
        </pre>
      </div>

      {/* Core OS Concepts Demonstrated */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <h2 className="text-sm font-semibold text-slate-900">DFS Cycle Detection</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Directed edges model both assignments (<span className="font-mono text-sky-700">Resource → Process</span>) and requests (<span className="font-mono text-amber-700">Process → Resource</span>). A recursion-stack DFS extracts exact cycle members and throws <span className="font-mono text-slate-800">DeadlockDetectedException</span>.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <h2 className="text-sm font-semibold text-slate-900">Lowest-Priority Victim Recovery</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Clicking Resolve Deadlock selects the deadlocked process with the lowest priority integer (1–10), terminates it, frees all held resource instances, and wakes waiting threads via <span className="font-mono text-slate-800">notifyAll()</span>.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <h2 className="text-sm font-semibold text-slate-900">Synchronized Thread Competition</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            In the desktop Java app, <span className="font-mono text-slate-800">ThreadSimulator</span> launches one <span className="font-mono text-slate-800">Thread</span> per process competing for <span className="font-mono text-slate-800">synchronized</span> resource monitor locks using <span className="font-mono text-slate-800">wait()</span> and <span className="font-mono text-slate-800">notifyAll()</span>.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <h2 className="text-sm font-semibold text-slate-900">Binary Snapshot Serialization</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Desktop snapshots serialize the full <span className="font-mono text-slate-800">SimulationModel</span> graph with <span className="font-mono text-slate-800">ObjectOutputStream</span> and <span className="font-mono text-slate-800">ObjectInputStream</span>, re-hydrating transient monitor locks on load.
          </p>
        </div>
      </div>
    </div>
  );
};
