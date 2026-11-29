import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import * as d3 from "d3";
import type { D3ZoomEvent, ZoomBehavior } from "d3";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  graphNodeHeight,
  graphNodeWidth,
  type GraphEdge,
  type GraphNode,
  type NodeHealth,
} from "../types/graph";

export interface FocusRequest {
  nodeId: string;
  seq: number;
}

interface D3GraphCanvasProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  selectedNodeId: string | null;
  focusRequest: FocusRequest | null;
  onNodeClick: (nodeId: string) => void;
  onBackgroundClick?: () => void;
  onInitialRenderComplete?: () => void;
}

interface HoveredNode {
  id: string;
  x: number;
  y: number;
}

interface DragState {
  nodeId: string;
  offsetX: number;
  offsetY: number;
  startClientX: number;
  startClientY: number;
  pointerId: number;
  didMove: boolean;
}

interface SimNode extends d3.SimulationNodeDatum {
  id: string;
}

interface SimLink extends d3.SimulationLinkDatum<SimNode> {
  source: string | SimNode;
  target: string | SimNode;
  type: string;
}

const nodeRadius = 10;
const selectedNodeRadius = 13;
const iconSize = 16;

const typeColors: Record<string, string> = {
  namespace: "#9467bd",
  node: "#ff7f0e",
  pod: "#1f77b4",
  service: "#2ca02c",
  ingress: "#17becf",
  deployment: "#e377c2",
  replicaSet: "#d62728",
  daemonSet: "#4f46e5",
  statefulSet: "#14b8a6",
  configMap: "#f59e0b",
  secret: "#eab308",
  serviceAccount: "#8b5cf6",
  endpointSlice: "#22c55e",
  persistentVolume: "#64748b",
  persistentVolumeClaim: "#0ea5e9",
  cronJob: "#84cc16",
  job: "#a3e635",
  horizontalPodAutoscaler: "#ec4899",
};

const healthRingColors: Record<Exclude<NodeHealth, "healthy" | "unknown">, string> = {
  warning: "#f59e0b",
  error: "#ef4444",
};

const healthTextColors: Record<NodeHealth, string> = {
  healthy: "text-emerald-400",
  warning: "text-amber-400",
  error: "text-red-400",
  unknown: "text-muted-foreground",
};

export default function D3GraphCanvas({
  nodes,
  edges,
  selectedNodeId,
  focusRequest,
  onNodeClick,
  onBackgroundClick,
  onInitialRenderComplete,
}: D3GraphCanvasProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const viewportRef = useRef<SVGGElement | null>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const simulationRef = useRef<d3.Simulation<SimNode, SimLink> | null>(null);
  const simNodeByIdRef = useRef<Map<string, SimNode>>(new Map());
  const positionsRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const nodeElementsRef = useRef<Map<string, SVGGElement>>(new Map());
  const edgeElementsRef = useRef<Map<string, SVGLineElement>>(new Map());
  const nodesRef = useRef<GraphNode[]>(nodes);
  const edgesByIdRef = useRef<Map<string, GraphEdge>>(new Map());
  const dragStateRef = useRef<DragState | null>(null);
  const bgPointerDownRef = useRef<{ x: number; y: number } | null>(null);
  const didInitialFitRef = useRef(false);
  const [hoveredNode, setHoveredNode] = useState<HoveredNode | null>(null);

  const nodeById = useMemo(
    () => new Map(nodes.map((node) => [node.id, node])),
    [nodes],
  );
  const edgesById = useMemo(
    () => new Map(edges.map((edge) => [edge.id, edge])),
    [edges],
  );

  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);

  useEffect(() => {
    edgesByIdRef.current = edgesById;
  }, [edgesById]);

  const applyPositionsToDom = useCallback(() => {
    nodeElementsRef.current.forEach((el, id) => {
      const pos = positionsRef.current.get(id);
      if (pos) {
        el.setAttribute("transform", `translate(${pos.x}, ${pos.y})`);
      }
    });

    edgeElementsRef.current.forEach((el, id) => {
      const edge = edgesByIdRef.current.get(id);
      if (!edge) return;
      const sourcePos = positionsRef.current.get(edge.source);
      const targetPos = positionsRef.current.get(edge.target);
      if (!sourcePos || !targetPos) return;
      el.setAttribute("x1", String(sourcePos.x));
      el.setAttribute("y1", String(sourcePos.y));
      el.setAttribute("x2", String(targetPos.x));
      el.setAttribute("y2", String(targetPos.y));
    });
  }, []);

  useLayoutEffect(() => {
    applyPositionsToDom();
  });

  const hoveredGraphNode = hoveredNode
    ? nodeById.get(hoveredNode.id) || null
    : null;
  const hoveredEdgeCount = useMemo(() => {
    if (!hoveredGraphNode) return 0;
    return edges.filter(
      (edge) =>
        edge.source === hoveredGraphNode.id ||
        edge.target === hoveredGraphNode.id,
    ).length;
  }, [edges, hoveredGraphNode]);
  const hoveredNamespace = hoveredGraphNode?.data.namespace;

  const { connectedNodeIds, connectedEdgeIds } = useMemo(() => {
    if (!selectedNodeId) {
      return {
        connectedNodeIds: null as Set<string> | null,
        connectedEdgeIds: null as Set<string> | null,
      };
    }

    const nodeSet = new Set<string>([selectedNodeId]);
    const edgeSet = new Set<string>();
    for (const edge of edges) {
      if (edge.source === selectedNodeId || edge.target === selectedNodeId) {
        edgeSet.add(edge.id);
        nodeSet.add(edge.source);
        nodeSet.add(edge.target);
      }
    }
    return { connectedNodeIds: nodeSet, connectedEdgeIds: edgeSet };
  }, [edges, selectedNodeId]);

  const nodeIdsKey = useMemo(
    () => nodes.map((node) => node.id).sort().join("|"),
    [nodes],
  );
  const edgeIdsKey = useMemo(
    () => edges.map((edge) => edge.id).sort().join("|"),
    [edges],
  );

  const getGraphPoint = useCallback((event: ReactPointerEvent) => {
    const svg = svgRef.current;
    if (!svg) return null;

    const bounds = svg.getBoundingClientRect();
    const transform = d3.zoomTransform(svg);
    const [x, y] = transform.invert([
      event.clientX - bounds.left,
      event.clientY - bounds.top,
    ]);

    return { x, y };
  }, []);

  const handleNodePointerDown = useCallback(
    (node: GraphNode, event: ReactPointerEvent<SVGElement | HTMLElement>) => {
      if (!event.isPrimary) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;

      const point = getGraphPoint(event);
      if (!point) return;

      if (event.pointerType !== "mouse") {
        setHoveredNode(null);
      }

      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);

      const center = positionsRef.current.get(node.id) ?? {
        x: node.position.x + graphNodeWidth / 2,
        y: node.position.y + graphNodeHeight / 2,
      };
      dragStateRef.current = {
        nodeId: node.id,
        offsetX: point.x - center.x,
        offsetY: point.y - center.y,
        startClientX: event.clientX,
        startClientY: event.clientY,
        pointerId: event.pointerId,
        didMove: false,
      };
    },
    [getGraphPoint],
  );

  const handleNodePointerMove = useCallback(
    (event: ReactPointerEvent<SVGElement | HTMLElement>) => {
      const dragState = dragStateRef.current;
      if (!dragState || dragState.pointerId !== event.pointerId) return;

      if (!dragState.didMove) {
        if (
          Math.hypot(
            event.clientX - dragState.startClientX,
            event.clientY - dragState.startClientY,
          ) < 6
        ) {
          return;
        }
        dragState.didMove = true;
        simulationRef.current?.alphaTarget(0.3).restart();
      }

      const point = getGraphPoint(event);
      if (!point) return;

      event.stopPropagation();
      const nextCenter = {
        x: point.x - dragState.offsetX,
        y: point.y - dragState.offsetY,
      };
      positionsRef.current.set(dragState.nodeId, nextCenter);

      const simNode = simNodeByIdRef.current.get(dragState.nodeId);
      if (simNode) {
        simNode.fx = nextCenter.x;
        simNode.fy = nextCenter.y;
      }

      applyPositionsToDom();

      setHoveredNode((current) =>
        current?.id === dragState.nodeId
          ? {
              id: dragState.nodeId,
              x: event.clientX,
              y: event.clientY,
            }
          : current,
      );
    },
    [applyPositionsToDom, getGraphPoint],
  );

  const handleNodePointerUp = useCallback(
    (event: ReactPointerEvent<SVGElement | HTMLElement>) => {
      const dragState = dragStateRef.current;
      if (!dragState || dragState.pointerId !== event.pointerId) return;

      event.stopPropagation();
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      dragStateRef.current = null;

      if (dragState.didMove) {
        const simNode = simNodeByIdRef.current.get(dragState.nodeId);
        if (simNode && simulationRef.current) {
          simNode.fx = null;
          simNode.fy = null;
          simulationRef.current.alphaTarget(0);
        }
      } else {
        onNodeClick(dragState.nodeId);
      }
    },
    [onNodeClick],
  );

  const handleNodePointerCancel = useCallback(
    (event: ReactPointerEvent<SVGElement | HTMLElement>) => {
      const dragState = dragStateRef.current;
      if (!dragState || dragState.pointerId !== event.pointerId) return;

      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      dragStateRef.current = null;

      if (dragState.didMove) {
        const simNode = simNodeByIdRef.current.get(dragState.nodeId);
        if (simNode && simulationRef.current) {
          simNode.fx = null;
          simNode.fy = null;
          simulationRef.current.alphaTarget(0);
        }
      }
    },
    [],
  );

  const fitView = useCallback((duration = 450) => {
    const svg = svgRef.current;
    const currentNodes = nodesRef.current;
    if (!svg || !zoomRef.current || currentNodes.length === 0) return;

    const width = svg.clientWidth;
    const height = svg.clientHeight;
    if (width === 0 || height === 0) return;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const node of currentNodes) {
      const center = positionsRef.current.get(node.id);
      const cx = center?.x ?? node.position.x + graphNodeWidth / 2;
      const cy = center?.y ?? node.position.y + graphNodeHeight / 2;
      minX = Math.min(minX, cx - graphNodeWidth / 2);
      minY = Math.min(minY, cy - graphNodeHeight / 2);
      maxX = Math.max(maxX, cx + graphNodeWidth / 2);
      maxY = Math.max(maxY, cy + graphNodeHeight / 2);
    }

    const graphWidth = Math.max(maxX - minX, graphNodeWidth);
    const graphHeight = Math.max(maxY - minY, graphNodeHeight);
    const scale = Math.min(
      1.2,
      Math.max(
        0.15,
        Math.min(width / graphWidth, height / graphHeight) * 0.85,
      ),
    );
    const x = (width - graphWidth * scale) / 2 - minX * scale;
    const y = (height - graphHeight * scale) / 2 - minY * scale;
    const transform = d3.zoomIdentity.translate(x, y).scale(scale);

    d3.select(svg)
      .transition()
      .duration(duration)
      .call(zoomRef.current.transform, transform);
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    const viewport = viewportRef.current;
    if (!svg || !viewport) return;

    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.12, 3])
      .filter((event) => {
        if (
          event.type === "touchstart" &&
          (event as TouchEvent).touches?.length >= 2
        ) {
          return true;
        }
        const target = event.target as Element | null;
        if (!target?.closest("[data-node-drag-handle]")) return true;
        return event.type === "wheel";
      })
      .on("zoom", (event: D3ZoomEvent<SVGSVGElement, unknown>) => {
        viewport.setAttribute("transform", event.transform.toString());
        viewport.classList.toggle("d3-zoom-compact", event.transform.k < 0.55);
      });

    zoomRef.current = zoom;
    d3.select(svg).call(zoom);

    return () => {
      d3.select(svg).on(".zoom", null);
      zoomRef.current = null;
    };
  }, []);

  useEffect(() => {
    simulationRef.current?.stop();

    const currentNodes = nodeIdsKey
      ? nodeIdsKey
          .split("|")
          .map((nodeId) => nodeById.get(nodeId))
          .filter((node): node is GraphNode => Boolean(node))
      : [];
    const currentEdges = edgeIdsKey
      ? edgeIdsKey
          .split("|")
          .map((edgeId) => edgesById.get(edgeId))
          .filter((edge): edge is GraphEdge => Boolean(edge))
      : [];
    const columns = Math.max(1, Math.ceil(Math.sqrt(currentNodes.length)));
    const spacing = 42;
    const simNodes: SimNode[] = currentNodes.map((node, index) => {
      const existingCenter = positionsRef.current.get(node.id);
      if (existingCenter) {
        return { id: node.id, x: existingCenter.x, y: existingCenter.y };
      }

      const column = index % columns;
      const row = Math.floor(index / columns);
      return {
        id: node.id,
        x: (column - columns / 2) * spacing,
        y: row * spacing,
      };
    });
    const simLinks: SimLink[] = currentEdges.map((edge) => ({
      source: edge.source,
      target: edge.target,
      type: edge.label,
    }));

    simNodeByIdRef.current = new Map(simNodes.map((node) => [node.id, node]));

    const simulation = d3
      .forceSimulation<SimNode>(simNodes)
      .force(
        "link",
        d3
          .forceLink<SimNode, SimLink>(simLinks)
          .id((node) => node.id)
          .distance((link) => {
            if (link.type === "owner") return 52;
            if (link.type === "contains") return 46;
            return 66;
          })
          .strength(0.85),
      )
      .force("charge", d3.forceManyBody<SimNode>().strength(-95))
      .force("collide", d3.forceCollide<SimNode>(14).strength(0.95))
      .force("x", d3.forceX<SimNode>(0).strength(0.12))
      .force("y", d3.forceY<SimNode>(0).strength(0.12));

    const preTicks = didInitialFitRef.current ? 15 : 80;
    if (simNodes.length > 0) {
      simulation.tick(preTicks);
    }

    const nextPositions = new Map<string, { x: number; y: number }>();
    for (const simNode of simNodes) {
      nextPositions.set(simNode.id, {
        x: simNode.x ?? 0,
        y: simNode.y ?? 0,
      });
    }
    positionsRef.current = nextPositions;
    applyPositionsToDom();

    let animationFrame: number | null = null;
    simulation.on("tick", () => {
      if (animationFrame !== null) return;

      animationFrame = requestAnimationFrame(() => {
        animationFrame = null;
        for (const simNode of simNodes) {
          positionsRef.current.set(simNode.id, {
            x: simNode.x ?? 0,
            y: simNode.y ?? 0,
          });
        }
        applyPositionsToDom();
      });
    });

    simulationRef.current = simulation;

    return () => {
      if (animationFrame !== null) {
        cancelAnimationFrame(animationFrame);
      }
      simulation.stop();
    };
  }, [applyPositionsToDom, edgeIdsKey, edgesById, nodeById, nodeIdsKey]);

  useEffect(() => {
    if (didInitialFitRef.current || nodes.length === 0) return;
    didInitialFitRef.current = true;
    fitView();
  }, [fitView, nodes.length]);

  useEffect(() => {
    if (!onInitialRenderComplete || nodes.length === 0) return;

    let firstFrame: number | null = null;
    let secondFrame: number | null = null;
    const timeout = window.setTimeout(() => {
      firstFrame = requestAnimationFrame(() => {
        secondFrame = requestAnimationFrame(onInitialRenderComplete);
      });
    }, 350);

    return () => {
      window.clearTimeout(timeout);
      if (firstFrame !== null) {
        cancelAnimationFrame(firstFrame);
      }
      if (secondFrame !== null) {
        cancelAnimationFrame(secondFrame);
      }
    };
  }, [nodes.length, onInitialRenderComplete]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !zoomRef.current || !focusRequest) return;

    const center = positionsRef.current.get(focusRequest.nodeId);
    if (!center) return;

    const width = svg.clientWidth;
    const height = svg.clientHeight;
    const scale = 1.3;
    const targetY = width < 768 ? height * 0.25 : height / 2;
    const transform = d3.zoomIdentity
      .translate(width / 2 - center.x * scale, targetY - center.y * scale)
      .scale(scale);

    d3.select(svg)
      .transition()
      .duration(650)
      .call(zoomRef.current.transform, transform);
  }, [focusRequest]);

  return (
    <div className="relative h-full w-full bg-background">
      <svg
        ref={svgRef}
        className="h-full w-full touch-none select-none cursor-grab active:cursor-grabbing"
        onPointerDown={(event) => {
          if (!event.isPrimary) {
            bgPointerDownRef.current = null;
            return;
          }
          const target = event.target as Element | null;
          if (target?.closest("[data-node-drag-handle]")) {
            bgPointerDownRef.current = null;
            return;
          }
          bgPointerDownRef.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerUp={(event) => {
          if (!event.isPrimary) {
            bgPointerDownRef.current = null;
            return;
          }
          const start = bgPointerDownRef.current;
          bgPointerDownRef.current = null;
          if (!start) return;
          const target = event.target as Element | null;
          if (target?.closest("[data-node-drag-handle]")) return;
          if (
            Math.hypot(event.clientX - start.x, event.clientY - start.y) < 5
          ) {
            onBackgroundClick?.();
          }
        }}
      >
        <defs>
          <pattern
            id="grid"
            width="24"
            height="24"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 24 0 L 0 0 0 24"
              fill="none"
              stroke="rgba(148, 163, 184, 0.12)"
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#grid)" />
        <g ref={viewportRef}>
          <g>
            {edges.map((edge) => {
              const isHighlighted = connectedEdgeIds
                ? connectedEdgeIds.has(edge.id)
                : false;
              const isDimmed = connectedEdgeIds ? !isHighlighted : false;

              return (
                <g
                  key={edge.id}
                  className={edge.animated ? "d3-edge-flow" : ""}
                >
                  <line
                    ref={(el) => {
                      if (el) {
                        edgeElementsRef.current.set(edge.id, el);
                      } else {
                        edgeElementsRef.current.delete(edge.id);
                      }
                    }}
                    stroke={edge.style.stroke}
                    strokeOpacity={
                      isHighlighted ? 0.95 : isDimmed ? 0.08 : 0.6
                    }
                    strokeWidth={
                      isHighlighted ? 1.3 : edge.style.strokeWidth
                    }
                    strokeLinecap="round"
                  />
                </g>
              );
            })}
          </g>
          <g stroke="#fff" strokeWidth="1.5">
            {nodes.map((node) => {
              const selected = selectedNodeId === node.id;
              const color = typeColors[node.type] || "#7f7f7f";
              const radius = selected ? selectedNodeRadius : nodeRadius;
              const isDimmed = connectedNodeIds
                ? !connectedNodeIds.has(node.id)
                : false;
              const ringColor =
                node.data.health === "error" || node.data.health === "warning"
                  ? healthRingColors[node.data.health]
                  : null;

              return (
                <g
                  key={node.id}
                  ref={(el) => {
                    if (el) {
                      nodeElementsRef.current.set(node.id, el);
                    } else {
                      nodeElementsRef.current.delete(node.id);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  aria-label={`${node.type} ${node.data.label}`}
                  opacity={isDimmed ? 0.18 : 1}
                  onPointerDown={(event) => handleNodePointerDown(node, event)}
                  onPointerMove={handleNodePointerMove}
                  onPointerUp={handleNodePointerUp}
                  onPointerCancel={handleNodePointerCancel}
                  onPointerEnter={(event) => {
                    if (event.pointerType !== "mouse") return;
                    setHoveredNode({
                      id: node.id,
                      x: event.clientX,
                      y: event.clientY,
                    });
                  }}
                  onPointerLeave={() => setHoveredNode(null)}
                  onKeyDown={(event: ReactKeyboardEvent<SVGGElement>) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onNodeClick(node.id);
                    }
                  }}
                  className="cursor-move outline-none"
                  data-node-drag-handle="true"
                >
                  <circle
                    r={radius + 6}
                    fill="transparent"
                    stroke="none"
                  />
                  {ringColor && (
                    <circle
                      r={radius + 2.5}
                      fill="none"
                      stroke={ringColor}
                      strokeWidth={1.2}
                    />
                  )}
                  <circle
                    r={radius}
                    fill={color}
                    fillOpacity={0.28}
                    stroke={selected ? "#bfdbfe" : "none"}
                    strokeWidth={selected ? 0.7 : 0}
                  />
                  <image
                    href={`/k8s/${node.data.icon}`}
                    x={-iconSize / 2}
                    y={-iconSize / 2}
                    width={iconSize}
                    height={iconSize}
                    preserveAspectRatio="xMidYMid meet"
                    className="pointer-events-none"
                  />
                  {selectedNodeId && connectedNodeIds?.has(node.id) && (
                    <text
                      y={radius + 9}
                      textAnchor="middle"
                      fontSize={6.5}
                      fontWeight={selected ? 600 : 400}
                      fill={selected ? "#ffffff" : "rgba(255,255,255,0.8)"}
                      stroke="rgba(0,0,0,0.9)"
                      strokeWidth={2.2}
                      paintOrder="stroke"
                      className="pointer-events-none select-none"
                    >
                      {node.data.label.length > 22
                        ? `${node.data.label.slice(0, 21)}…`
                        : node.data.label}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </g>
      </svg>
      {hoveredGraphNode && hoveredNode && (
        <Card
          className="pointer-events-none fixed z-50 min-w-48 max-w-[min(20rem,calc(100vw-24px))] bg-popover/95 px-3 py-2 text-xs text-popover-foreground shadow-md backdrop-blur-md"
          style={{
            left: Math.max(
              12,
              Math.min(hoveredNode.x + 14, window.innerWidth - 336),
            ),
            top: Math.max(
              12,
              Math.min(hoveredNode.y + 14, window.innerHeight - 160),
            ),
          }}
        >
          <div className="mb-1.5 flex min-w-0 items-center gap-2">
            <img
              src={`/k8s/${hoveredGraphNode.data.icon}`}
              alt=""
              className="h-4 w-4 shrink-0"
            />
            <span className="min-w-0 truncate font-semibold text-foreground">
              {hoveredGraphNode.data.label}
            </span>
          </div>
          <div className="space-y-0.5 text-[11px]">
            <div className="flex min-w-0 justify-between gap-4">
              <span className="shrink-0 text-muted-foreground">Type</span>
              <span className="min-w-0 truncate text-right text-foreground">
                {hoveredGraphNode.type}
              </span>
            </div>
            {hoveredNamespace !== undefined && hoveredNamespace !== "" && (
              <div className="flex min-w-0 justify-between gap-4">
                <span className="shrink-0 text-muted-foreground">Namespace</span>
                <span className="min-w-0 truncate text-right text-foreground">
                  {hoveredNamespace}
                </span>
              </div>
            )}
            {hoveredGraphNode.data.health !== "unknown" && (
              <div className="flex min-w-0 justify-between gap-4">
                <span className="shrink-0 text-muted-foreground">Health</span>
                <span
                  className={`min-w-0 truncate text-right font-semibold ${healthTextColors[hoveredGraphNode.data.health]}`}
                >
                  {hoveredGraphNode.data.health}
                </span>
              </div>
            )}
            <div className="flex min-w-0 justify-between gap-4">
              <span className="shrink-0 text-muted-foreground">Edges</span>
              <span className="shrink-0 tabular-nums text-foreground">
                {hoveredEdgeCount}
              </span>
            </div>
            <div className="truncate pt-0.5 text-[10px] text-muted-foreground">
              {hoveredGraphNode.id}
            </div>
          </div>
        </Card>
      )}
      <div className="mb-[env(safe-area-inset-bottom)] absolute bottom-3 left-3 flex items-center overflow-hidden rounded-lg border border-border bg-card/90 shadow-sm backdrop-blur-md md:bottom-4 md:left-4">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => {
            const svg = svgRef.current;
            if (!svg || !zoomRef.current) return;
            d3.select(svg)
              .transition()
              .duration(180)
              .call(zoomRef.current.scaleBy, 1.2);
          }}
          className="h-10 w-10 rounded-none text-muted-foreground hover:text-foreground md:h-8 md:w-8"
          aria-label="Zoom in"
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
        <Separator orientation="vertical" className="h-5 md:h-4" />
        <Button
          variant="ghost"
          size="icon"
          onClick={() => {
            const svg = svgRef.current;
            if (!svg || !zoomRef.current) return;
            d3.select(svg)
              .transition()
              .duration(180)
              .call(zoomRef.current.scaleBy, 0.8);
          }}
          className="h-10 w-10 rounded-none text-muted-foreground hover:text-foreground md:h-8 md:w-8"
          aria-label="Zoom out"
        >
          <Minus className="h-3.5 w-3.5" />
        </Button>
        <Separator orientation="vertical" className="h-5 md:h-4" />
        <Button
          variant="ghost"
          size="sm"
          onClick={() => fitView(250)}
          className="h-10 rounded-none px-3.5 text-xs font-semibold text-muted-foreground hover:text-foreground md:h-8 md:px-3"
        >
          Fit
        </Button>
      </div>
    </div>
  );
}
