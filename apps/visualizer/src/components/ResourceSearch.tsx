import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { GraphNode } from "../types/graph";
import ResourceIcon from "./ResourceIcon";

interface ResourceSearchProps {
  nodes: GraphNode[];
  onSelectNode: (nodeId: string) => void;
}

export default function ResourceSearch({
  nodes,
  onSelectNode,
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
    <div className="flex w-full flex-col gap-2 sm:w-96">
      <div className="bg-white/5 backdrop-blur-md p-2 rounded-lg border border-white/10 shadow-xl flex items-center gap-2">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="h-4 w-4 text-white/50"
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
          ref={inputRef}
          type="text"
          className="bg-transparent border-none outline-none text-white text-xs flex-1"
          placeholder="Search resources... (press /)"
          value={filterValue}
          onChange={(e) => {
            setFilterValue(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
        />
        {filterValue && (
          <button
            type="button"
            onClick={() => {
              setFilterValue("");
              setActiveIndex(0);
            }}
            className="text-white/30 hover:text-white/70 transition-colors"
            aria-label="Clear search"
          >
            <svg
              className="w-3 h-3"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        )}
      </div>

      {resultNodes.length > 0 && (
        <div className="flex max-h-[42vh] w-full flex-col overflow-hidden rounded-lg border border-white/10 bg-white/5 shadow-xl backdrop-blur-md sm:max-h-[85vh] sm:w-96">
          <div className="overflow-y-auto no-scrollbar">
            {resultNodes.map((node, index) => {
              const resourceType = node.id.split(":")[0] || "Pod";
              const label = node.data.label || node.id;
              const isActive = index === clampedActiveIndex;

              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => handleSelect(node.id)}
                  onMouseEnter={() => setActiveIndex(index)}
                  className={`w-full flex items-center gap-3 p-2 transition-colors text-left group border-b border-white/[0.02] ${
                    isActive ? "bg-white/15" : "hover:bg-white/10"
                  }`}
                >
                  <ResourceIcon
                    resourceType={resourceType}
                    className="w-5 h-5 flex-shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs text-white font-medium truncate group-hover:text-blue-400">
                      {label}
                    </div>
                    <div className="text-[10px] text-white/40 truncate">
                      {node.id}
                    </div>
                  </div>
                </button>
              );
            })}
            {filteredNodes.length > 15 && (
              <div className="p-2 text-center text-[10px] text-white/30 italic border-t border-white/5">
                Showing top 15 of {filteredNodes.length} results
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
