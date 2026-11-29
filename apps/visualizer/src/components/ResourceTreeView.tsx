import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Server,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { buildResourceTree, type TreeNodeItem } from "@/lib/resourceTree";
import { cn } from "@/lib/utils";
import type { GraphEdge, GraphNode } from "@/types/graph";
import ResourceIcon from "./ResourceIcon";

interface ResourceTreeViewProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  selectedNodeId: string | null;
  isolated: boolean;
  issuesOnly: boolean;
  onSelectNode: (nodeId: string) => void;
}

type ExpandMode = "auto" | "all" | "none";

function TreeRow({
  item,
  depth,
  selectedNodeId,
  isExpanded,
  onToggleExpand,
  onSelectNode,
  registerRowRef,
}: {
  item: TreeNodeItem;
  depth: number;
  selectedNodeId: string | null;
  isExpanded: (key: string) => boolean;
  onToggleExpand: (key: string, currentlyExpanded: boolean) => void;
  onSelectNode: (nodeId: string) => void;
  registerRowRef: (nodeId: string, el: HTMLDivElement | null) => void;
}) {
  const hasChildren = item.children.length > 0;
  const expanded = hasChildren && isExpanded(item.key);
  const isSelected = Boolean(item.node && item.node.id === selectedNodeId);
  const nodeHealth = item.node?.data.health;

  return (
    <div>
      <div
        ref={(el) => {
          if (item.node) {
            registerRowRef(item.node.id, el);
          }
        }}
        role="button"
        tabIndex={0}
        onClick={() => {
          if (item.node) {
            onSelectNode(item.node.id);
          } else if (hasChildren) {
            onToggleExpand(item.key, expanded);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            if (item.node) {
              onSelectNode(item.node.id);
            } else if (hasChildren) {
              onToggleExpand(item.key, expanded);
            }
          } else if (event.key === "ArrowRight" && hasChildren && !expanded) {
            event.preventDefault();
            onToggleExpand(item.key, false);
          } else if (event.key === "ArrowLeft" && hasChildren && expanded) {
            event.preventDefault();
            onToggleExpand(item.key, true);
          }
        }}
        className={cn(
          "flex min-w-0 cursor-pointer items-center gap-1.5 rounded-md px-2 py-2 text-xs transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring md:py-1.5",
          isSelected
            ? "bg-accent text-accent-foreground"
            : "text-foreground/90 hover:bg-accent/60 hover:text-foreground",
        )}
      >
        {hasChildren ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={(event) => {
              event.stopPropagation();
              onToggleExpand(item.key, expanded);
            }}
            aria-label={expanded ? `Collapse ${item.label}` : `Expand ${item.label}`}
            className="h-5 w-5 shrink-0 text-muted-foreground hover:bg-transparent hover:text-foreground"
          >
            <ChevronRight
              className={cn(
                "h-3.5 w-3.5 transition-transform",
                expanded ? "rotate-90" : "rotate-0",
              )}
            />
          </Button>
        ) : (
          <span className="w-5 shrink-0" />
        )}

        {item.isVirtual && item.resourceType === "Cluster" ? (
          <Server className="h-4 w-4 shrink-0 text-muted-foreground" />
        ) : (
          <ResourceIcon
            resourceType={item.resourceType}
            className="h-4 w-4 shrink-0"
          />
        )}

        <span
          className={cn(
            "min-w-0 flex-1 truncate",
            depth === 0 ? "font-medium" : "font-normal",
          )}
        >
          {item.label}
        </span>

        {nodeHealth === "error" && (
          <span
            className="h-2 w-2 shrink-0 rounded-full bg-red-400"
            title="Error"
          />
        )}
        {nodeHealth === "warning" && (
          <span
            className="h-2 w-2 shrink-0 rounded-full bg-amber-400"
            title="Warning"
          />
        )}

        {hasChildren && item.errorCount > 0 && (
          <Badge
            variant="outline"
            className="shrink-0 border-red-500/30 px-1.5 py-0 text-[10px] tabular-nums text-red-400"
          >
            {item.errorCount} err
          </Badge>
        )}
        {hasChildren && item.warningCount > 0 && (
          <Badge
            variant="outline"
            className="shrink-0 border-amber-500/30 px-1.5 py-0 text-[10px] tabular-nums text-amber-400"
          >
            {item.warningCount} warn
          </Badge>
        )}

        {!item.isVirtual && depth > 0 && (
          <span className="hidden shrink-0 text-[11px] text-muted-foreground sm:inline">
            {item.resourceType}
          </span>
        )}

        {hasChildren && (
          <Badge
            variant="secondary"
            className="shrink-0 px-1.5 py-0 text-[10px] tabular-nums text-muted-foreground"
          >
            {item.descendantCount}
          </Badge>
        )}
      </div>

      {hasChildren && expanded && (
        <div className="ml-4 border-l border-border/50 pl-2">
          {item.children.map((child) => (
            <TreeRow
              key={child.key}
              item={child}
              depth={depth + 1}
              selectedNodeId={selectedNodeId}
              isExpanded={isExpanded}
              onToggleExpand={onToggleExpand}
              onSelectNode={onSelectNode}
              registerRowRef={registerRowRef}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function ResourceTreeView({
  nodes,
  edges,
  selectedNodeId,
  isolated,
  issuesOnly,
  onSelectNode,
}: ResourceTreeViewProps) {
  const [expandMode, setExpandMode] = useState<ExpandMode>("auto");
  const [overrides, setOverrides] = useState<Map<string, boolean>>(
    () => new Map(),
  );
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const { roots, ancestorMap, branchKeys, namespaceCount } = useMemo(
    () => buildResourceTree(nodes, edges),
    [nodes, edges],
  );

  const autoExpanded = useMemo(() => {
    const next = new Set<string>();
    if (expandMode === "all") {
      for (const key of branchKeys) {
        next.add(key);
      }
    } else if (expandMode === "auto") {
      if (isolated || issuesOnly) {
        for (const key of branchKeys) {
          next.add(key);
        }
      } else if (roots.length <= 4) {
        for (const root of roots) {
          next.add(root.key);
        }
      }
    }

    if (selectedNodeId) {
      const ancestors = ancestorMap.get(selectedNodeId);
      if (ancestors) {
        for (const key of ancestors) {
          next.add(key);
        }
      }
    }

    return next;
  }, [ancestorMap, branchKeys, expandMode, isolated, issuesOnly, roots, selectedNodeId]);

  const isExpanded = (key: string): boolean => {
    const override = overrides.get(key);
    return override !== undefined ? override : autoExpanded.has(key);
  };

  const handleToggleExpand = (key: string, currentlyExpanded: boolean) => {
    setOverrides((prev) => {
      const next = new Map(prev);
      next.set(key, !currentlyExpanded);
      return next;
    });
  };

  const handleExpandAll = () => {
    setExpandMode("all");
    setOverrides(new Map());
  };

  const handleCollapseAll = () => {
    setExpandMode("none");
    setOverrides(new Map());
  };

  const registerRowRef = (nodeId: string, el: HTMLDivElement | null) => {
    if (el) {
      rowRefs.current.set(nodeId, el);
    } else {
      rowRefs.current.delete(nodeId);
    }
  };

  useEffect(() => {
    if (!selectedNodeId) return;
    const el = rowRefs.current.get(selectedNodeId);
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedNodeId]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
      {/* Toolbar aligned with floating SidebarTrigger + View Tabs */}
      <div className="flex h-16 shrink-0 items-center justify-end gap-1.5 px-3 md:h-14">
        <span className="mr-1 hidden text-xs tabular-nums text-muted-foreground sm:inline">
          {nodes.length} resources · {namespaceCount} namespaces
        </span>
        <Button
          variant="outline"
          size="icon"
          onClick={handleExpandAll}
          title="Expand all"
          aria-label="Expand all"
          className="h-10 w-10 text-muted-foreground hover:text-foreground md:h-8 md:w-8"
        >
          <ChevronsUpDown className="h-3.5 w-3.5" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          onClick={handleCollapseAll}
          title="Collapse all"
          aria-label="Collapse all"
          className="h-10 w-10 text-muted-foreground hover:text-foreground md:h-8 md:w-8"
        >
          <ChevronsDownUp className="h-3.5 w-3.5" />
        </Button>
      </div>
      <Separator className="bg-border/40" />

      <ScrollArea className="min-h-0 flex-1">
        {roots.length === 0 ? (
          <div className="flex h-64 items-center justify-center text-xs text-muted-foreground">
            No matching resources
          </div>
        ) : (
          <div className="space-y-0.5 p-2.5">
            {roots.map((root) => (
              <TreeRow
                key={root.key}
                item={root}
                depth={0}
                selectedNodeId={selectedNodeId}
                isExpanded={isExpanded}
                onToggleExpand={handleToggleExpand}
                onSelectNode={onSelectNode}
                registerRowRef={registerRowRef}
              />
            ))}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
