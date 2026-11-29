import { useMemo, useState, type ReactNode } from "react";
import { edgeTypeColors, type GraphEdge, type GraphNode } from "../types/graph";
import { typeMapping } from "../types/resources";
import ResourceIcon from "./ResourceIcon";

export type ViewPreset = "workloads" | "network" | "config" | "all";

const PRESET_LABELS: Array<{ id: ViewPreset; label: string }> = [
  { id: "workloads", label: "Workloads" },
  { id: "network", label: "Network" },
  { id: "config", label: "Config" },
  { id: "all", label: "All" },
];

interface ResourceTypeFilterProps {
  allNodes: GraphNode[];
  allEdges: GraphEdge[];
  visibleResourceTypes: Set<string>;
  setVisibleResourceTypes: (types: Set<string>) => void;
  hiddenEdgeTypes: Set<string>;
  setHiddenEdgeTypes: (types: Set<string>) => void;
  namespaces: string[];
  hiddenNamespaces: Set<string>;
  setHiddenNamespaces: (namespaces: Set<string>) => void;
  activePreset: ViewPreset | null;
  onSelectPreset: (preset: ViewPreset) => void;
  issuesOnly: boolean;
  setIssuesOnly: (value: boolean) => void;
  hideZeroReplicaSets: boolean;
  setHideZeroReplicaSets: (value: boolean) => void;
  className?: string;
}

function FilterCheckbox({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <span className="relative flex h-3.5 w-3.5 flex-shrink-0 items-center justify-center">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={`flex h-3.5 w-3.5 items-center justify-center rounded-[4px] border transition-colors ${
          checked
            ? "border-blue-400/70 bg-blue-500/85 text-white"
            : "border-white/20 bg-white/[0.04] text-transparent group-hover:border-white/35"
        }`}
      >
        <svg
          className="h-2.5 w-2.5"
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M2.5 6.5L5 9L9.5 3.5" />
        </svg>
      </span>
    </span>
  );
}

function FilterSwitch({
  checked,
  onChange,
  accent = "blue",
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  accent?: "blue" | "amber";
}) {
  const activeTrack =
    accent === "amber" ? "bg-amber-500/80" : "bg-blue-500/80";

  return (
    <span className="relative inline-flex h-4 w-7 flex-shrink-0 items-center">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={`h-4 w-7 rounded-full border border-white/10 transition-colors ${
          checked ? activeTrack : "bg-white/10"
        }`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute left-0.5 h-3 w-3 rounded-full bg-white shadow-sm transition-transform ${
          checked ? "translate-x-3" : "translate-x-0"
        }`}
      />
    </span>
  );
}

function FilterSection({
  title,
  badge,
  isOpen,
  onToggle,
  onSelectAll,
  onSelectNone,
  children,
}: {
  title: string;
  badge?: string;
  isOpen: boolean;
  onToggle: () => void;
  onSelectAll: () => void;
  onSelectNone: () => void;
  children: ReactNode;
}) {
  return (
    <div className="border-t border-white/[0.07] pt-2.5">
      <div className="flex items-center justify-between mb-1.5">
        <button
          type="button"
          onClick={onToggle}
          className="flex items-center gap-1.5 text-left text-white/75 hover:text-white transition-colors"
        >
          <svg
            className={`h-3 w-3 text-white/45 transition-transform ${
              isOpen ? "rotate-90" : "rotate-0"
            }`}
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4.5 2.5L8 6L4.5 9.5" />
          </svg>
          <span className="text-[10px] font-semibold uppercase tracking-wider">
            {title}
          </span>
          {badge && (
            <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[9px] tabular-nums text-white/55">
              {badge}
            </span>
          )}
        </button>
        <div
          className="flex items-center gap-1.5 text-[10px]"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={onSelectAll}
            className="text-blue-300/90 hover:text-blue-200 transition-colors"
          >
            All
          </button>
          <span className="text-white/20">/</span>
          <button
            type="button"
            onClick={onSelectNone}
            className="text-white/50 hover:text-white/85 transition-colors"
          >
            None
          </button>
        </div>
      </div>
      {isOpen && children}
    </div>
  );
}

export default function ResourceTypeFilter({
  allNodes,
  allEdges,
  visibleResourceTypes,
  setVisibleResourceTypes,
  hiddenEdgeTypes,
  setHiddenEdgeTypes,
  namespaces,
  hiddenNamespaces,
  setHiddenNamespaces,
  activePreset,
  onSelectPreset,
  issuesOnly,
  setIssuesOnly,
  hideZeroReplicaSets,
  setHideZeroReplicaSets,
  className = "",
}: ResourceTypeFilterProps) {
  const [namespaceQuery, setNamespaceQuery] = useState("");
  const [openSections, setOpenSections] = useState({
    namespaces: true,
    resources: true,
    edges: true,
  });

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const resourceCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const node of allNodes) {
      counts.set(node.type, (counts.get(node.type) || 0) + 1);
    }
    return counts;
  }, [allNodes]);

  const namespaceCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const node of allNodes) {
      const ns = node.data.namespace;
      if (ns) {
        counts.set(ns, (counts.get(ns) || 0) + 1);
      }
    }
    return counts;
  }, [allNodes]);

  const filteredNamespaces = useMemo(() => {
    const q = namespaceQuery.trim().toLowerCase();
    if (!q) return namespaces;
    return namespaces.filter((ns) => ns.toLowerCase().includes(q));
  }, [namespaceQuery, namespaces]);

  const edgeTypeCounts = useMemo(
    () =>
      Array.from(
        allEdges.reduce((counts, edge) => {
          counts.set(edge.label, (counts.get(edge.label) || 0) + 1);
          return counts;
        }, new Map<string, number>()),
      ).sort(([left], [right]) => left.localeCompare(right)),
    [allEdges],
  );

  const toggleType = (type: string, checked: boolean) => {
    const newSet = new Set(visibleResourceTypes);
    if (checked) {
      newSet.add(type);
    } else {
      newSet.delete(type);
    }
    setVisibleResourceTypes(newSet);
  };

  const toggleEdgeType = (type: string, checked: boolean) => {
    const newSet = new Set(hiddenEdgeTypes);
    if (checked) {
      newSet.delete(type);
    } else {
      newSet.add(type);
    }
    setHiddenEdgeTypes(newSet);
  };

  const toggleNamespace = (ns: string, checked: boolean) => {
    const newSet = new Set(hiddenNamespaces);
    if (checked) {
      newSet.delete(ns);
    } else {
      newSet.add(ns);
    }
    setHiddenNamespaces(newSet);
  };

  const handleReset = () => {
    onSelectPreset("workloads");
    setHiddenNamespaces(new Set());
    setHiddenEdgeTypes(new Set());
    setIssuesOnly(false);
    setHideZeroReplicaSets(true);
    setNamespaceQuery("");
  };

  const isModified =
    activePreset !== "workloads" ||
    hiddenNamespaces.size > 0 ||
    hiddenEdgeTypes.size > 0 ||
    issuesOnly ||
    !hideZeroReplicaSets;

  return (
    <div
      className={`flex max-h-[72vh] w-72 select-none flex-col overflow-hidden rounded-xl border border-white/10 bg-zinc-950/80 p-3.5 shadow-2xl backdrop-blur-xl ${className}`}
    >
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <svg
            className="h-3.5 w-3.5 text-white/65"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M2 3.5h12L9.5 8.5v4l-3 1.5v-5.5L2 3.5z" />
          </svg>
          <h3 className="text-xs font-semibold tracking-wide text-white">
            Filter
          </h3>
        </div>
        {isModified && (
          <button
            type="button"
            onClick={handleReset}
            className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-white/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            Reset
          </button>
        )}
      </div>

      {/* Segmented Presets + Quick Switches */}
      <div className="mb-3 space-y-2.5">
        <div className="flex rounded-lg border border-white/10 bg-white/[0.04] p-0.5">
          {PRESET_LABELS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectPreset(preset.id)}
              className={`flex-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition-all ${
                activePreset === preset.id
                  ? "bg-white/15 text-white shadow-sm"
                  : "text-white/55 hover:text-white/90"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="space-y-1">
          <label className="flex cursor-pointer items-center justify-between rounded-md px-1.5 py-1 text-xs text-white/85 transition-colors hover:bg-white/[0.06]">
            <span>Issues only</span>
            <FilterSwitch
              checked={issuesOnly}
              onChange={setIssuesOnly}
              accent="amber"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between rounded-md px-1.5 py-1 text-xs text-white/85 transition-colors hover:bg-white/[0.06]">
            <span>Hide 0-replica RS</span>
            <FilterSwitch
              checked={hideZeroReplicaSets}
              onChange={setHideZeroReplicaSets}
              accent="blue"
            />
          </label>
        </div>
      </div>

      {/* Scrollable Sections */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto no-scrollbar pr-0.5">
        {namespaces.length > 0 && (
          <FilterSection
            title="Namespaces"
            badge={`${namespaces.length - hiddenNamespaces.size}/${namespaces.length}`}
            isOpen={openSections.namespaces}
            onToggle={() => toggleSection("namespaces")}
            onSelectAll={() => setHiddenNamespaces(new Set())}
            onSelectNone={() => setHiddenNamespaces(new Set(namespaces))}
          >
            <div className="relative mb-2">
              <svg
                className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-white/35"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path
                  fillRule="evenodd"
                  d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z"
                  clipRule="evenodd"
                />
              </svg>
              <input
                type="text"
                value={namespaceQuery}
                onChange={(e) => setNamespaceQuery(e.target.value)}
                placeholder="Filter namespaces..."
                className="w-full rounded-lg border border-white/10 bg-white/[0.04] py-1 pl-6 pr-6 text-[11px] text-white placeholder-white/30 outline-none transition-colors focus:border-white/25 focus:bg-white/[0.07]"
              />
              {namespaceQuery && (
                <button
                  type="button"
                  onClick={() => setNamespaceQuery("")}
                  aria-label="Clear namespace filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-white/35 hover:text-white/75"
                >
                  ×
                </button>
              )}
            </div>
            <div className="max-h-36 space-y-0.5 overflow-y-auto no-scrollbar">
              {filteredNamespaces.map((ns) => (
                <label
                  key={ns}
                  className="group flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-xs text-white/90 transition-colors hover:bg-white/[0.06]"
                >
                  <FilterCheckbox
                    checked={!hiddenNamespaces.has(ns)}
                    onChange={(checked) => toggleNamespace(ns, checked)}
                  />
                  <span className="flex-1 truncate text-xs">{ns}</span>
                  <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] tabular-nums text-white/55">
                    {namespaceCounts.get(ns) || 0}
                  </span>
                </label>
              ))}
            </div>
          </FilterSection>
        )}

        <FilterSection
          title="Resource Types"
          badge={`${visibleResourceTypes.size}/${Object.keys(typeMapping).length}`}
          isOpen={openSections.resources}
          onToggle={() => toggleSection("resources")}
          onSelectAll={() =>
            setVisibleResourceTypes(new Set(Object.values(typeMapping)))
          }
          onSelectNone={() => setVisibleResourceTypes(new Set())}
        >
          <div className="space-y-0.5">
            {Object.keys(typeMapping).map((resourceType) => {
              const type = typeMapping[resourceType];
              const count = resourceCounts.get(type) || 0;
              return (
                <label
                  key={resourceType}
                  className={`group flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-xs text-white/90 transition-colors hover:bg-white/[0.06] ${
                    count === 0 ? "opacity-45" : ""
                  }`}
                >
                  <FilterCheckbox
                    checked={visibleResourceTypes.has(type)}
                    onChange={(checked) => toggleType(type, checked)}
                  />
                  <ResourceIcon
                    resourceType={resourceType}
                    className="h-3.5 w-3.5 flex-shrink-0"
                  />
                  <span className="flex-1 truncate">{resourceType}</span>
                  <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] tabular-nums text-white/55">
                    {count}
                  </span>
                </label>
              );
            })}
          </div>
        </FilterSection>

        <FilterSection
          title="Edge Types"
          badge={`${edgeTypeCounts.length - hiddenEdgeTypes.size}/${edgeTypeCounts.length}`}
          isOpen={openSections.edges}
          onToggle={() => toggleSection("edges")}
          onSelectAll={() => setHiddenEdgeTypes(new Set())}
          onSelectNone={() =>
            setHiddenEdgeTypes(new Set(edgeTypeCounts.map(([type]) => type)))
          }
        >
          <div className="space-y-0.5">
            {edgeTypeCounts.map(([type, count]) => (
              <label
                key={type}
                className="group flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-xs text-white/90 transition-colors hover:bg-white/[0.06]"
              >
                <FilterCheckbox
                  checked={!hiddenEdgeTypes.has(type)}
                  onChange={(checked) => toggleEdgeType(type, checked)}
                />
                <span
                  className="h-[3px] w-3 flex-shrink-0 rounded-full"
                  style={{ backgroundColor: edgeTypeColors[type] ?? "#999" }}
                />
                <span className="flex-1 truncate text-xs">{type}</span>
                <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] tabular-nums text-white/55">
                  {count}
                </span>
              </label>
            ))}
          </div>
        </FilterSection>
      </div>
    </div>
  );
}
