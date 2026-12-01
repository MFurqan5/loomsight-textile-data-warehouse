import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Key, Link2, Sparkles } from 'lucide-react';
import { StatusBadge } from './ui';
import { formatNumber } from '../services/api';

interface WarehouseTableMeta {
  table_name: string;
  table_type: string;
  description: string;
  record_count: number;
  column_count: number;
  primary_keys?: string[];
  columns: { name: string; type: string; nullable: boolean; is_pk?: boolean }[];
  foreign_keys: { column: string; references: string }[];
}

const NODE_POSITIONS: Record<string, { x: number; y: number }> = {
  // Top row — Conformed Dimensions
  dim_date: { x: 60, y: 30 },
  dim_product: { x: 410, y: 30 },
  dim_factory: { x: 760, y: 30 },

  // Middle row — Fact Tables (Constellation Center)
  fact_sales: { x: 35, y: 245 },
  fact_production: { x: 295, y: 245 },
  fact_inventory: { x: 555, y: 245 },
  fact_purchase: { x: 815, y: 245 },

  // Bottom row — Domain Dimensions
  dim_customer: { x: 60, y: 485 },
  dim_department: { x: 410, y: 485 },
  dim_supplier: { x: 760, y: 485 },
};

const NODE_W = 220;
const NODE_H = 150;

export const StarSchemaDiagram: React.FC<{
  tables: WarehouseTableMeta[];
  onInspectTable: (tableName: string) => void;
}> = ({ tables, onInspectTable }) => {
  const [starFilter, setStarFilter] = useState<'all' | 'fact_sales' | 'fact_production' | 'fact_inventory' | 'fact_purchase'>('all');
  const [selectedNode, setSelectedNode] = useState<string>('fact_sales');

  const tableMap = useMemo(() => {
    const m: Record<string, WarehouseTableMeta> = {};
    tables.forEach((t) => {
      if (NODE_POSITIONS[t.table_name]) m[t.table_name] = t;
    });
    return m;
  }, [tables]);

  // Dynamically derive all relationships straight from PostgreSQL foreign keys
  const edges = useMemo(() => {
    const list: { from: string; to: string; fkCol: string }[] = [];
    Object.values(tableMap).forEach((t) => {
      (t.foreign_keys || []).forEach((fk) => {
        const targetTable = fk.references.split('.')[0];
        if (tableMap[targetTable]) {
          list.push({ from: t.table_name, to: targetTable, fkCol: fk.column });
        }
      });
    });
    return list;
  }, [tableMap]);

  const activeEdges = useMemo(() => {
    if (starFilter !== 'all') {
      return edges.filter((e) => e.from === starFilter);
    }
    return edges;
  }, [edges, starFilter]);

  const activeNodeSet = useMemo(() => {
    if (starFilter === 'all') return new Set(Object.keys(tableMap));
    const s = new Set<string>([starFilter]);
    activeEdges.forEach((e) => s.add(e.to));
    return s;
  }, [starFilter, activeEdges, tableMap]);

  const selectedMeta = tableMap[selectedNode];

  return (
    <div className="space-y-4">
      {/* Star Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 mr-2">
            <Sparkles className="h-3.5 w-3.5 text-teal-600" />
            View Star:
          </span>
          {[
            { id: 'all', label: 'Galaxy / All 4 Stars' },
            { id: 'fact_sales', label: 'Sales Star' },
            { id: 'fact_production', label: 'Production Star' },
            { id: 'fact_inventory', label: 'Inventory Star' },
            { id: 'fact_purchase', label: 'Purchasing Star' },
          ].map((s) => (
            <button
              key={s.id}
              onClick={() => {
                setStarFilter(s.id as any);
                if (s.id !== 'all') setSelectedNode(s.id);
              }}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                starFilter === s.id
                  ? 'bg-teal-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#0A1628] dark:bg-teal-600" /> Fact Table
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-teal-600/20 border border-teal-600" /> Dimension (SCD2)
          </span>
          <span className="text-emerald-600 dark:text-emerald-400 font-medium">● Live PostgreSQL Metadata</span>
        </div>
      </div>

      {/* Interactive SVG + Node Canvas */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#0B1120]">
        <div className="relative mx-auto" style={{ width: 1070, height: 660 }}>
          {/* Dynamic SVG Foreign-Key Connector Lines */}
          <svg className="pointer-events-none absolute inset-0 h-full w-full" width={1070} height={660}>
            <defs>
              <marker id="arrow-teal" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#0D9488" />
              </marker>
              <marker id="arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#94A3B8" />
              </marker>
            </defs>
            {activeEdges.map((edge, idx) => {
              const pFrom = NODE_POSITIONS[edge.from];
              const pTo = NODE_POSITIONS[edge.to];
              if (!pFrom || !pTo) return null;

              const x1 = pFrom.x + NODE_W / 2;
              const y1 = pTo.y < pFrom.y ? pFrom.y : pFrom.y + NODE_H;
              const x2 = pTo.x + NODE_W / 2;
              const y2 = pTo.y < pFrom.y ? pTo.y + NODE_H : pTo.y;
              const midY = (y1 + y2) / 2;

              const isHighlighted =
                starFilter !== 'all' || edge.from === selectedNode || edge.to === selectedNode;

              return (
                <path
                  key={`${edge.from}-${edge.to}-${idx}`}
                  d={`M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`}
                  fill="none"
                  stroke={isHighlighted ? '#0D9488' : '#CBD5E1'}
                  strokeWidth={isHighlighted ? 2.2 : 1.2}
                  strokeOpacity={isHighlighted ? 0.95 : 0.6}
                  markerEnd={isHighlighted ? 'url(#arrow-teal)' : 'url(#arrow-muted)'}
                />
              );
            })}
          </svg>

          {/* Dynamic Table Nodes */}
          {Object.entries(NODE_POSITIONS).map(([name, pos]) => {
            const meta = tableMap[name];
            if (!meta) return null;
            const isFact = meta.table_type === 'Fact';
            const isScd2 = meta.table_type.includes('SCD2');
            const isVisible = activeNodeSet.has(name);
            const isSelected = selectedNode === name;
            const fkCols = new Set((meta.foreign_keys || []).map((f) => f.column));

            return (
              <div
                key={name}
                onClick={() => setSelectedNode(name)}
                style={{ left: pos.x, top: pos.y, width: NODE_W, height: NODE_H }}
                className={`absolute cursor-pointer rounded-lg border bg-white shadow-sm transition-all dark:bg-slate-900 overflow-hidden ${
                  !isVisible ? 'opacity-25 scale-[0.98]' : 'opacity-100'
                } ${
                  isSelected
                    ? 'border-teal-600 ring-2 ring-teal-500/30 shadow-md z-20'
                    : 'border-slate-200 hover:border-teal-400 dark:border-slate-700 z-10'
                }`}
              >
                {/* Card Header */}
                <div
                  className={`flex items-center justify-between px-2.5 py-2 text-xs font-semibold ${
                    isFact
                      ? 'bg-[#0A1628] text-white'
                      : isScd2
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                  }`}
                >
                  <span className="truncate">{meta.table_name}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                      isFact || isScd2
                        ? 'bg-white/15 text-white'
                        : 'bg-white text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {formatNumber(meta.record_count)}
                  </span>
                </div>

                {/* Key Columns Preview */}
                <div className="p-2 space-y-1 text-[11px]">
                  {meta.columns.slice(0, 5).map((col) => {
                    const isFk = fkCols.has(col.name);
                    return (
                      <div key={col.name} className="flex items-center justify-between gap-1 text-slate-600 dark:text-slate-300">
                        <span className="flex items-center gap-1 truncate">
                          {col.is_pk ? (
                            <Key className="h-3 w-3 shrink-0 text-amber-500" />
                          ) : isFk ? (
                            <Link2 className="h-3 w-3 shrink-0 text-blue-500" />
                          ) : (
                            <span className="inline-block w-3 text-center text-slate-300">·</span>
                          )}
                          <span className={`truncate ${col.is_pk ? 'font-semibold text-slate-900 dark:text-white' : ''}`}>
                            {col.name}
                          </span>
                        </span>
                        <span className="text-[9px] text-slate-400 shrink-0 uppercase">
                          {col.type.split('(')[0].slice(0, 7)}
                        </span>
                      </div>
                    );
                  })}
                  {meta.columns.length > 5 && (
                    <div className="pt-0.5 text-[10px] text-slate-400">
                      +{meta.columns.length - 5} more columns
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected Table Inspector Bar */}
      {selectedMeta && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">{selectedMeta.table_name}</span>
              <StatusBadge label={selectedMeta.table_type} tone={selectedMeta.table_type === 'Fact' ? 'blue' : 'emerald'} />
              <span className="text-xs text-slate-500 tabular-nums">
                {formatNumber(selectedMeta.record_count)} rows · {selectedMeta.column_count} columns
              </span>
            </div>
            <p className="text-xs text-slate-500">{selectedMeta.description}</p>
          </div>
          <button
            onClick={() => onInspectTable(selectedMeta.table_name)}
            className="inline-flex items-center gap-1.5 rounded-md bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
          >
            Inspect Columns & Sample Rows <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
