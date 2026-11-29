import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import type { GraphNode } from "@/types/graph";
import ResourceIcon from "./ResourceIcon";

interface ResourceSearchProps {
  nodes: GraphNode[];
  onSelectNode: (nodeId: string) => void;
  onAfterSelect?: () => void;
  className?: string;
}

export default function ResourceSearch({
  nodes,
  onSelectNode,
  onAfterSelect,
  className,
}: ResourceSearchProps) {
  const [filterValue, setFilterValue] = useState<string>("");
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleGlobalKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      inputRef.current?.focus();
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, []);

  const filteredNodes = useMemo(() => {
    const query = filterValue.trim().toLowerCase();
    if (!query) return [];
    return nodes.filter((node) => {
      const label = node.data.label;
      return (
        node.id.toLowerCase().includes(query) ||
        label.toLowerCase().includes(query)
      );
    });
  }, [filterValue, nodes]);

  const resultNodes = useMemo(
    () => filteredNodes.slice(0, 15),
    [filteredNodes],
  );

  const clampedActiveIndex =
    resultNodes.length === 0
      ? 0
      : Math.min(activeIndex, resultNodes.length - 1);

  const handleSelect = (nodeId: string) => {
    const node = nodes.find((n) => n.id === nodeId);
    if (node) {
      onSelectNode(nodeId);
      onAfterSelect?.();
      setFilterValue("");
      setActiveIndex(0);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      if (resultNodes.length === 0) return;
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % resultNodes.length);
    } else if (event.key === "ArrowUp") {
      if (resultNodes.length === 0) return;
      event.preventDefault();
      setActiveIndex(
        (prev) => (prev - 1 + resultNodes.length) % resultNodes.length,
      );
    } else if (event.key === "Enter") {
      const selected = resultNodes[clampedActiveIndex];
      if (selected) {
        event.preventDefault();
        handleSelect(selected.id);
        inputRef.current?.blur();
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setFilterValue("");
      setActiveIndex(0);
      inputRef.current?.blur();
    }
  };

  return (
    <div className={cn("relative w-full", className)}>
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground" />
        <Input
          ref={inputRef}
          type="text"
          className="h-10 pl-8 pr-9 md:h-8 md:pr-8"
          placeholder="Search resources..."
          value={filterValue}
          onChange={(e) => {
            setFilterValue(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
        />
        {filterValue ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              setFilterValue("");
              setActiveIndex(0);
            }}
            className="absolute right-0.5 h-9 w-9 text-muted-foreground md:h-7 md:w-7"
            aria-label="Clear search"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        ) : (
          <kbd className="pointer-events-none absolute right-2 hidden rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground sm:inline-flex">
            /
          </kbd>
        )}
      </div>

      {resultNodes.length > 0 && (
        <Card className="absolute left-0 right-0 top-full z-40 mt-1.5 overflow-hidden bg-popover/95 text-popover-foreground shadow-md backdrop-blur-xl">
          <ScrollArea className="max-h-[50dvh]">
            <div className="p-1">
              {resultNodes.map((node, index) => {
                const resourceType = node.id.split(":")[0] || "Pod";
                const label = node.data.label || node.id;
                const isActive = index === clampedActiveIndex;

                return (
                  <Button
                    key={node.id}
                    variant="ghost"
                    onClick={() => handleSelect(node.id)}
                    onMouseEnter={() => setActiveIndex(index)}
                    className={cn(
                      "h-auto w-full min-w-0 justify-start gap-2.5 overflow-hidden rounded-md px-2 py-2 text-left",
                      isActive && "bg-accent text-accent-foreground",
                    )}
                  >
                    <ResourceIcon
                      resourceType={resourceType}
                      className="h-5 w-5 flex-shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-foreground">
                        {label}
                      </div>
                      <div className="truncate text-[10px] font-normal text-muted-foreground">
                        {node.id}
                      </div>
                    </div>
                  </Button>
                );
              })}
              {filteredNodes.length > 15 && (
                <div className="p-2 text-center text-[10px] text-muted-foreground">
                  Showing top 15 of {filteredNodes.length} results
                </div>
              )}
            </div>
          </ScrollArea>
        </Card>
      )}
    </div>
  );
}
