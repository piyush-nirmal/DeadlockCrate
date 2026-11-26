import React, { useRef, useState } from 'react';
import { RotateCcw, AlertTriangle, ShieldCheck } from 'lucide-react';
import { RagState } from '../engine/deadlockEngine';

interface RagCanvasProps {
  state: RagState;
  onMoveNode: (nodeId: string, isProcess: boolean, x: number, y: number) => void;
  onResetLayout: (width: number, height: number) => void;
  onClearGraph: () => void;
}

const PROCESS_R = 30;
const RESOURCE_HALF = 28;

export const RagCanvas: React.FC<RagCanvasProps> = ({
  state,
  onMoveNode,
  onResetLayout,
  onClearGraph,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragging, setDragging] = useState<{ id: string; isProcess: boolean } | null>(null);

  const deadNodes = new Set(state.deadlockedNodeIds);
  const deadEdges = new Set(state.deadlockedEdges);
  const hasDeadlock = deadNodes.size > 0;

  const getSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const x = Math.max(46, Math.min(rect.width - 46, clientX - rect.left));
    const y = Math.max(54, Math.min(rect.height - 46, clientY - rect.top));
    return { x, y };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { x, y } = getSvgCoords(e.clientX, e.clientY);
    onMoveNode(dragging.id, dragging.isProcess, x, y);
  };

  const handlePointerUp = () => {
    setDragging(null);
  };

  const handleResetClick = () => {
    const rect = svgRef.current?.getBoundingClientRect();
    onResetLayout(rect?.width || 760, rect?.height || 440);
  };

  const procMap = new Map(state.processes.map((p) => [p.id, p]));
  const resMap = new Map(state.resources.map((r) => [r.id, r]));

  const renderEdge = (
    key: string,
    from: { x: number; y: number },
    to: { x: number; y: number },
    startOffset: number,
    endOffset: number,
    dashed: boolean,
    isDead: boolean,
    label: string,
    curveOffset: number
  ) => {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return null;

    const ux = dx / dist;
    const uy = dy / dist;
    const sx = from.x + ux * startOffset;
    const sy = from.y + uy * startOffset;
    const ex = to.x - ux * (endOffset + 8);
    const ey = to.y - uy * (endOffset + 8);

    const mx = (sx + ex) / 2 - uy * curveOffset;
    const my = (sy + ey) / 2 + ux * curveOffset;

    const labelX = 0.25 * sx + 0.5 * mx + 0.25 * ex;
    const labelY = 0.25 * sy + 0.5 * my + 0.25 * ey;

    const strokeColor = isDead ? '#DC2626' : dashed ? '#D97706' : '#0284C7';
    const markerId = isDead ? 'arrow-dead' : dashed ? 'arrow-req' : 'arrow-alloc';

    return (
      <g key={key}>
        <path
          d={`M ${sx} ${sy} Q ${mx} ${my} ${ex} ${ey}`}
          fill="none"
          stroke={strokeColor}
          strokeWidth={isDead ? 2.6 : 2.1}
          strokeDasharray={dashed ? '7 5' : undefined}
          markerEnd={`url(#${markerId})`}
        />
        <rect
          x={labelX - 24}
          y={labelY - 10}
          width={48}
          height={18}
          rx={4}
          fill="#FFFFFF"
          stroke={isDead ? '#FCA5A5' : '#E2E8F0'}
          strokeWidth={1}
        />
        <text
          x={labelX}
          y={labelY + 3}
          textAnchor="middle"
          className="font-mono text-[10px] font-semibold select-none"
          fill={strokeColor}
        >
          {label}
        </text>
      </g>
    );
  };

  return (
    <div className="flex flex-col h-full bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Canvas Stage Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-200 bg-white">
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold text-slate-900">Resource Allocation Graph</span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          {hasDeadlock ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600">
              <AlertTriangle className="w-3.5 h-3.5" />
              DEADLOCK DETECTED ({state.deadlockedNodeIds.join(', ')})
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700">
              <ShieldCheck className="w-3.5 h-3.5" />
              NOMINAL · Drag nodes to inspect edges
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetClick}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Layout
          </button>
          <button
            type="button"
            onClick={onClearGraph}
            className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Clear Graph
          </button>
        </div>
      </div>

      {/* Interactive SVG Graph Surface */}
      <div className="relative flex-1 min-h-[380px] bg-slate-50">
        <svg
          ref={svgRef}
          className="w-full h-full touch-none select-none"
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          <defs>
            <pattern id="rag-dot-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="12" cy="12" r="1.15" fill="#CBD5E1" />
            </pattern>
            <marker id="arrow-alloc" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#0284C7" />
            </marker>
            <marker id="arrow-req" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#D97706" />
            </marker>
            <marker id="arrow-dead" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#DC2626" />
            </marker>
          </defs>

          <rect width="100%" height="100%" fill="url(#rag-dot-grid)" />

          {/* Allocation Edges (Resource -> Process, solid) */}
          {Object.entries(state.allocations).map(([rId, pList]) => {
            const res = resMap.get(rId);
            if (!res) return null;
            const counts: Record<string, number> = {};
            pList.forEach((pId) => {
              counts[pId] = (counts[pId] || 0) + 1;
            });
            return Object.entries(counts).map(([pId, count]) => {
              const proc = procMap.get(pId);
              if (!proc) return null;
              const isDead = deadEdges.has(`${rId}->${pId}`);
              return renderEdge(
                `alloc-${rId}-${pId}`,
                res,
                proc,
                RESOURCE_HALF,
                PROCESS_R,
                false,
                isDead,
                count > 1 ? `ALLOC x${count}` : 'ALLOC',
                -26
              );
            });
          })}

          {/* Request Edges (Process -> Resource, dashed) */}
          {Object.entries(state.requests).map(([pId, rList]) => {
            const proc = procMap.get(pId);
            if (!proc) return null;
            return rList.map((rId) => {
              const res = resMap.get(rId);
              if (!res) return null;
              const isDead = deadEdges.has(`${pId}->${rId}`);
              return renderEdge(
                `req-${pId}-${rId}`,
                proc,
                res,
                PROCESS_R,
                RESOURCE_HALF,
                true,
                isDead,
                'REQ',
                26
              );
            });
          })}

          {/* Process Nodes (Circles) */}
          {state.processes.map((proc) => {
            const isDead = deadNodes.has(proc.id);
            return (
              <g
                key={proc.id}
                transform={`translate(${proc.x}, ${proc.y})`}
                className="cursor-grab active:cursor-grabbing"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.target as Element).releasePointerCapture?.(e.pointerId);
                  setDragging({ id: proc.id, isProcess: true });
                }}
              >
                <circle
                  r={PROCESS_R}
                  fill={isDead ? '#FEE2E2' : '#FFFFFF'}
                  stroke={isDead ? '#DC2626' : '#0F172A'}
                  strokeWidth={isDead ? 3 : 2}
                />
                <text
                  y={-2}
                  textAnchor="middle"
                  className="text-sm font-bold select-none"
                  fill={isDead ? '#B91C1C' : '#0F172A'}
                >
                  {proc.id}
                </text>
                <text
                  y={14}
                  textAnchor="middle"
                  className="font-mono text-[11px] tabular-nums select-none"
                  fill={isDead ? '#B91C1C' : '#475569'}
                >
                  Prio {proc.priority}
                </text>
              </g>
            );
          })}

          {/* Resource Nodes (Rounded Squares) */}
          {state.resources.map((res) => {
            const isDead = deadNodes.has(res.id);
            return (
              <g
                key={res.id}
                transform={`translate(${res.x}, ${res.y})`}
                className="cursor-grab active:cursor-grabbing"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.target as Element).releasePointerCapture?.(e.pointerId);
                  setDragging({ id: res.id, isProcess: false });
                }}
              >
                <rect
                  x={-RESOURCE_HALF}
                  y={-RESOURCE_HALF}
                  width={RESOURCE_HALF * 2}
                  height={RESOURCE_HALF * 2}
                  rx={10}
                  fill={isDead ? '#FEE2E2' : '#F1F5F9'}
                  stroke={isDead ? '#DC2626' : '#0284C7'}
                  strokeWidth={isDead ? 3 : 2}
                />
                <text
                  y={-2}
                  textAnchor="middle"
                  className="text-sm font-bold select-none"
                  fill={isDead ? '#B91C1C' : '#0F172A'}
                >
                  {res.id}
                </text>
                <text
                  y={14}
                  textAnchor="middle"
                  className="font-mono text-[11px] tabular-nums select-none"
                  fill={isDead ? '#B91C1C' : '#475569'}
                >
                  {res.availableInstances}/{res.totalInstances} free
                </text>
              </g>
            );
          })}
        </svg>

        {state.processes.length === 0 && state.resources.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-6">
            <p className="text-sm font-medium text-slate-700">Resource Allocation Graph is empty</p>
            <p className="text-xs text-slate-500 mt-1">
              Add a Process and Resource on the left, or click Load Deadlock Preset above.
            </p>
          </div>
        )}
      </div>

      {/* Bottom Legend Bar */}
      <div className="flex flex-wrap items-center gap-5 px-4 py-2 border-t border-slate-200 bg-white text-xs text-slate-600">
        <span className="inline-flex items-center gap-2">
          <span className="w-3.5 h-3.5 rounded-full border-2 border-slate-900 bg-white inline-block" />
          Process (Circle)
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3.5 h-3.5 rounded-sm border-2 border-sky-600 bg-slate-100 inline-block" />
          Resource (Square)
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-5 h-0.5 bg-sky-600 inline-block" />
          Allocated (R → P)
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-5 border-t-2 border-dashed border-amber-600 inline-block" />
          Requested (P → R)
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3.5 h-3.5 rounded-full border-2 border-red-600 bg-red-100 inline-block" />
          Deadlock Cycle
        </span>
      </div>
    </div>
  );
};
