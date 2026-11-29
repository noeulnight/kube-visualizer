import { useMemo, useState, type ReactNode } from "react";
import { ChevronRight, Search, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { edgeTypeColors, type GraphEdge, type GraphNode } from "@/types/graph";
import { typeMapping } from "@/types/resources";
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
}

function FilterSection({
  title,
  badge,
  isOpen,
  onOpenChange,
  onSelectAll,
  onSelectNone,
  children,
}: {
  title: string;
  badge?: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectAll: () => void;
  onSelectNone: () => void;
  children: ReactNode;
}) {
  return (
    <Collapsible
      open={isOpen}
      onOpenChange={onOpenChange}
      className="space-y-2 rounded-lg bg-background/45 p-2"
    >
      <div className="flex min-w-0 items-center justify-between gap-1">
        <CollapsibleTrigger asChild>
          <Button
            variant="ghost"
            size="xs"
            className="h-6 min-w-0 justify-start gap-1 px-1 text-muted-foreground hover:bg-transparent hover:text-foreground"
          >
            <ChevronRight
              className={`h-3 w-3 shrink-0 transition-transform ${
                isOpen ? "rotate-90" : "rotate-0"
              }`}
            />
            <span className="truncate text-[10px] font-semibold uppercase tracking-wide">
              {title}
            </span>
            {badge && (
              <Badge
                variant="secondary"
                className="shrink-0 px-1 py-0 text-[10px] tabular-nums text-muted-foreground"
              >
                {badge}
              </Badge>
            )}
          </Button>
        </CollapsibleTrigger>
        <div className="flex shrink-0 items-center gap-0.5">
          <Button
            variant="ghost"
            size="xs"
            onClick={onSelectAll}
            className="h-5 px-1 text-[10px] text-foreground/80 hover:text-foreground"
          >
            All
          </Button>
          <Button
            variant="ghost"
            size="xs"
            onClick={onSelectNone}
            className="h-5 px-1 text-[10px] text-muted-foreground hover:text-foreground"
          >
            None
          </Button>
        </div>
      </div>
      <CollapsibleContent className="space-y-1.5">{children}</CollapsibleContent>
    </Collapsible>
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
}: ResourceTypeFilterProps) {
  const [namespaceQuery, setNamespaceQuery] = useState("");
  const [openSections, setOpenSections] = useState({
    namespaces: true,
    resources: true,
    edges: true,
  });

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

  return (
    <div className="flex select-none flex-col gap-2.5 pb-3">
      {/* Presets + Quick Switches */}
      <div className="space-y-2">
        <Tabs
          value={activePreset ?? ""}
          onValueChange={(value) => onSelectPreset(value as ViewPreset)}
        >
          <TabsList className="w-full">
            {PRESET_LABELS.map((preset) => (
              <TabsTrigger key={preset.id} value={preset.id}>
                {preset.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="space-y-0.5 rounded-lg bg-background/45 p-1.5">
          <label className="flex min-w-0 cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-2 text-xs text-sidebar-foreground/90 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground md:py-1">
            <span className="truncate">Issues only</span>
            <Switch
              checked={issuesOnly}
              onCheckedChange={setIssuesOnly}
            />
          </label>
          <label className="flex min-w-0 cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-2 text-xs text-sidebar-foreground/90 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground md:py-1">
            <span className="truncate">Hide 0-replica RS</span>
            <Switch
              checked={hideZeroReplicaSets}
              onCheckedChange={setHideZeroReplicaSets}
            />
          </label>
        </div>
      </div>

      {/* Sections */}
      {namespaces.length > 0 && (
        <FilterSection
          title="Namespaces"
          badge={`${namespaces.length - hiddenNamespaces.size}/${namespaces.length}`}
          isOpen={openSections.namespaces}
          onOpenChange={(open) =>
            setOpenSections((prev) => ({ ...prev, namespaces: open }))
          }
          onSelectAll={() => setHiddenNamespaces(new Set())}
          onSelectNone={() => setHiddenNamespaces(new Set(namespaces))}
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={namespaceQuery}
              onChange={(e) => setNamespaceQuery(e.target.value)}
              placeholder="Filter namespaces..."
              className="h-9 pl-7 pr-8 text-base md:h-7 md:pr-7 md:text-[11px]"
            />
            {namespaceQuery && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setNamespaceQuery("")}
                aria-label="Clear namespace filter"
                className="absolute right-0.5 top-1/2 h-8 w-8 -translate-y-1/2 text-muted-foreground md:h-6 md:w-6"
              >
                <X className="h-3 w-3" />
              </Button>
            )}
          </div>
          <div className="max-h-36 space-y-0.5 overflow-y-auto no-scrollbar">
            {filteredNamespaces.map((ns) => (
              <label
                key={ns}
                className="flex min-w-0 cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-xs text-sidebar-foreground/90 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground md:py-1"
              >
                <Checkbox
                  checked={!hiddenNamespaces.has(ns)}
                  onCheckedChange={(checked) =>
                    toggleNamespace(ns, checked === true)
                  }
                />
                <span className="min-w-0 flex-1 truncate text-xs">{ns}</span>
                <Badge
                  variant="secondary"
                  className="shrink-0 px-1.5 py-0 text-[10px] tabular-nums text-muted-foreground"
                >
                  {namespaceCounts.get(ns) || 0}
                </Badge>
              </label>
            ))}
          </div>
        </FilterSection>
      )}

      <FilterSection
        title="Resource Types"
        badge={`${visibleResourceTypes.size}/${Object.keys(typeMapping).length}`}
        isOpen={openSections.resources}
        onOpenChange={(open) =>
          setOpenSections((prev) => ({ ...prev, resources: open }))
        }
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
                className={`flex min-w-0 cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-xs text-sidebar-foreground/90 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground md:py-1 ${
                  count === 0 ? "opacity-45" : ""
                }`}
              >
                <Checkbox
                  checked={visibleResourceTypes.has(type)}
                  onCheckedChange={(checked) =>
                    toggleType(type, checked === true)
                  }
                />
                <ResourceIcon
                  resourceType={resourceType}
                  className="h-3.5 w-3.5 flex-shrink-0"
                />
                <span className="min-w-0 flex-1 truncate">{resourceType}</span>
                <Badge
                  variant="secondary"
                  className="shrink-0 px-1.5 py-0 text-[10px] tabular-nums text-muted-foreground"
                >
                  {count}
                </Badge>
              </label>
            );
          })}
        </div>
      </FilterSection>

      <FilterSection
        title="Edge Types"
        badge={`${edgeTypeCounts.length - hiddenEdgeTypes.size}/${edgeTypeCounts.length}`}
        isOpen={openSections.edges}
        onOpenChange={(open) =>
          setOpenSections((prev) => ({ ...prev, edges: open }))
        }
        onSelectAll={() => setHiddenEdgeTypes(new Set())}
        onSelectNone={() =>
          setHiddenEdgeTypes(new Set(edgeTypeCounts.map(([type]) => type)))
        }
      >
        <div className="space-y-0.5">
          {edgeTypeCounts.map(([type, count]) => (
            <label
              key={type}
              className="flex min-w-0 cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-xs text-sidebar-foreground/90 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground md:py-1"
            >
              <Checkbox
                checked={!hiddenEdgeTypes.has(type)}
                onCheckedChange={(checked) =>
                  toggleEdgeType(type, checked === true)
                }
              />
              <span
                className="h-[3px] w-3 flex-shrink-0 rounded-full"
                style={{ backgroundColor: edgeTypeColors[type] ?? "#999" }}
              />
              <span className="min-w-0 flex-1 truncate text-xs">{type}</span>
              <Badge
                variant="secondary"
                className="shrink-0 px-1.5 py-0 text-[10px] tabular-nums text-muted-foreground"
              >
                {count}
              </Badge>
            </label>
          ))}
        </div>
      </FilterSection>
    </div>
  );
}
