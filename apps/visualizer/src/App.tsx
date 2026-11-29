import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import D3GraphCanvas, { type FocusRequest } from "./components/D3GraphCanvas";
import ResourceDetailPanel, {
  type RelatedResourceItem,
} from "./components/ResourceDetailPanel";
import ResourceSearch from "./components/ResourceSearch";
import ResourceTypeFilter, {
  type ViewPreset,
} from "./components/ResourceTypeFilter";
import {
  edgeTypeColors,
  type GraphEdge,
  type GraphNode,
  type NodeHealth,
} from "./types/graph";
import { typeMapping } from "./types/resources";

export interface EdgeData {
  source: string;
  target: string;
  type: string;
}

export const ResourceType = {
  Pod: "Pod",
  Namespace: "Namespace",
  Node: "Node",
  Ingress: "Ingress",
  PersistentVolumeClaim: "PersistentVolumeClaim",
  PersistentVolume: "PersistentVolume",
  Deployment: "Deployment",
  ReplicaSet: "ReplicaSet",
  Service: "Service",
  ConfigMap: "ConfigMap",
  Secret: "Secret",
  ServiceAccount: "ServiceAccount",
  EndpointSlice: "EndpointSlice",
  DaemonSet: "DaemonSet",
  StatefulSet: "StatefulSet",
  CronJob: "CronJob",
  Job: "Job",
  HorizontalPodAutoscaler: "HorizontalPodAutoscaler",
} as const;

export type ResourceType = (typeof ResourceType)[keyof typeof ResourceType];

export interface NodeMetadata {
  id: string;
  name: string;
  namespace: string | undefined;
  resourceType: ResourceType;
  health?: NodeHealth;
  scaledToZero?: boolean;
}

export interface Delta {
  addedNodes: NodeMetadata[];
  modifiedNodes: NodeMetadata[];
  removedNodes: string[];
  addedEdges: EdgeData[];
  removedEdges: EdgeData[];
  isSnapshot?: boolean;
}

const PRESETS: Record<ViewPreset, Set<string>> = {
  workloads: new Set([
    "namespace",
    "node",
    "deployment",
    "statefulSet",
    "daemonSet",
    "cronJob",
    "job",
    "pod",
    "service",
    "ingress",
    "horizontalPodAutoscaler",
  ]),
  network: new Set([
    "namespace",
    "ingress",
    "service",
    "endpointSlice",
    "pod",
  ]),
  config: new Set([
    "namespace",
    "pod",
    "configMap",
    "secret",
    "serviceAccount",
    "persistentVolumeClaim",
    "persistentVolume",
  ]),
  all: new Set(Object.values(typeMapping)),
};

const resourceIcons: Record<string, string> = {
  namespace: "ns.svg",
  domain: "ing.svg",
  node: "node.svg",
  pod: "pod.svg",
  service: "svc.svg",
  ingress: "ing.svg",
  deployment: "deploy.svg",
  replicaSet: "rs.svg",
  daemonSet: "ds.svg",
  statefulSet: "sts.svg",
  configMap: "cm.svg",
  secret: "secret.svg",
  serviceAccount: "sa.svg",
  endpointSlice: "ep.svg",
  persistentVolume: "pv.svg",
  persistentVolumeClaim: "pvc.svg",
  cronJob: "cronjob.svg",
  job: "job.svg",
  horizontalPodAutoscaler: "hpa.svg",
};

const getResourceIcon = (type: string) => resourceIcons[type] || "pod.svg";

const toGraphNode = (node: NodeMetadata): GraphNode => {
  const type = typeMapping[node.resourceType] || "pod";
  const namespace =
    node.resourceType === ResourceType.Namespace
      ? node.name
      : (node.namespace ?? "");
  return {
    id: node.id,
    type,
    data: {
      label: node.name,
      icon: getResourceIcon(type),
      namespace,
      health: node.health ?? "unknown",
      ...(node.scaledToZero ? { scaledToZero: true } : {}),
    },
    position: { x: 0, y: 0 },
  };
};

const createEdge = (edge: EdgeData): GraphEdge => {
  const stroke = edgeTypeColors[edge.type] ?? "#999";
  const animated = edge.type === "routes-to" || edge.type === "targets";

  return {
    id: `e-${edge.type}-${edge.source}-${edge.target}`,
    source: edge.source,
    target: edge.target,
    label: edge.type,
    animated,
    style: { stroke, strokeWidth: 0.7 },
  };
};

const isEmptyDelta = (delta: Delta) =>
  !delta.isSnapshot &&
  delta.addedNodes.length === 0 &&
  delta.modifiedNodes.length === 0 &&
  delta.removedNodes.length === 0 &&
  delta.addedEdges.length === 0 &&
  delta.removedEdges.length === 0;

const edgeKey = (edge: EdgeData) =>
  `${edge.type}|${edge.source}|${edge.target}`;

const mergeDeltas = (deltas: Delta[]): Delta => {
  const addedNodes = new Map<string, NodeMetadata>();
  const modifiedNodes = new Map<string, NodeMetadata>();
  const removedNodes = new Set<string>();
  const addedEdges = new Map<string, EdgeData>();
  const removedEdges = new Map<string, EdgeData>();
  let hasSnapshot = false;

  deltas.forEach((delta) => {
    if (delta.isSnapshot) {
      hasSnapshot = true;
      addedNodes.clear();
      modifiedNodes.clear();
      removedNodes.clear();
      addedEdges.clear();
      removedEdges.clear();
    }

    delta.addedNodes.forEach((node) => {
      removedNodes.delete(node.id);
      addedNodes.set(node.id, node);
    });

    delta.modifiedNodes.forEach((node) => {
      if (addedNodes.has(node.id)) {
        addedNodes.set(node.id, node);
        return;
      }
      if (!removedNodes.has(node.id)) {
        modifiedNodes.set(node.id, node);
      }
    });

    delta.removedNodes.forEach((nodeId) => {
      addedNodes.delete(nodeId);
      modifiedNodes.delete(nodeId);
      removedNodes.add(nodeId);
    });

    delta.addedEdges.forEach((edge) => {
      const key = edgeKey(edge);
      removedEdges.delete(key);
      addedEdges.set(key, edge);
    });

    delta.removedEdges.forEach((edge) => {
      const key = edgeKey(edge);
      addedEdges.delete(key);
      removedEdges.set(key, edge);
    });
  });

  return {
    addedNodes: Array.from(addedNodes.values()),
    modifiedNodes: Array.from(modifiedNodes.values()),
    removedNodes: Array.from(removedNodes),
    addedEdges: Array.from(addedEdges.values()),
    removedEdges: Array.from(removedEdges.values()),
    ...(hasSnapshot ? { isSnapshot: true } : {}),
  };
};

const readInitialUrlState = () => {
  const params = new URLSearchParams(window.location.search);
  const rawPreset = params.get("preset");
  const preset: ViewPreset =
    rawPreset && rawPreset in PRESETS ? (rawPreset as ViewPreset) : "workloads";
  const select = params.get("select") || null;
  const issues = params.get("issues") === "1";
  const isolate = params.get("isolate") === "1" && Boolean(select);
  const rawNs = params.get("ns");
  const nsAllowlist = rawNs
    ? new Set(
        rawNs
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      )
    : null;

  return { preset, select, issues, isolate, nsAllowlist };
};

export default function Flow() {
  const [initialUrl] = useState(readInitialUrlState);
  const [initialLoading, setInitialLoading] = useState<boolean>(true);
  const [initialGraphRendered, setInitialGraphRendered] =
    useState<boolean>(false);
  const [reconnecting, setReconnecting] = useState<boolean>(false);
  const [reconnectAttempt, setReconnectAttempt] = useState<number>(0);
  const [allNodes, setAllNodes] = useState<GraphNode[]>([]);
  const [allEdges, setAllEdges] = useState<GraphEdge[]>([]);
  const [activePreset, setActivePreset] = useState<ViewPreset | null>(
    initialUrl.preset,
  );
  const [visibleResourceTypes, setVisibleResourceTypes] = useState<Set<string>>(
    () => new Set(PRESETS[initialUrl.preset]),
  );
  const [hiddenEdgeTypes, setHiddenEdgeTypes] = useState<Set<string>>(
    new Set(),
  );
  const [hiddenNamespaces, setHiddenNamespaces] = useState<Set<string>>(
    new Set(),
  );
  const [namespaceAllowlist, setNamespaceAllowlist] =
    useState<Set<string> | null>(initialUrl.nsAllowlist);
  const [issuesOnly, setIssuesOnly] = useState<boolean>(initialUrl.issues);
  const [hideZeroReplicaSets, setHideZeroReplicaSets] = useState<boolean>(true);
  const [selectedResourceId, setSelectedResourceId] = useState<string | null>(
    initialUrl.select,
  );
  const [isolated, setIsolated] = useState<boolean>(initialUrl.isolate);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(
    initialUrl.select ? { nodeId: initialUrl.select, seq: 1 } : null,
  );
  const [detailRefreshKey, setDetailRefreshKey] = useState<number>(0);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);
  const [desktopFiltersOpen, setDesktopFiltersOpen] = useState<boolean>(true);
  const pendingDeltasRef = useRef<Delta[]>([]);
  const deltaFlushTimeoutRef = useRef<number | null>(null);
  const focusSeqRef = useRef<number>(initialUrl.select ? 1 : 0);
  const selectedResourceIdRef = useRef<string | null>(initialUrl.select);
  const isolatedRef = useRef<boolean>(initialUrl.isolate);

  useEffect(() => {
    selectedResourceIdRef.current = selectedResourceId;
  }, [selectedResourceId]);

  useEffect(() => {
    isolatedRef.current = isolated;
  }, [isolated]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (isolatedRef.current) {
          setIsolated(false);
        } else {
          setSelectedResourceId(null);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const availableNamespaces = useMemo(() => {
    const nsSet = new Set<string>();
    for (const node of allNodes) {
      if (node.data.namespace) {
        nsSet.add(node.data.namespace);
      }
    }
    return Array.from(nsSet).sort((a, b) => a.localeCompare(b));
  }, [allNodes]);

  const effectiveHiddenNamespaces = useMemo(() => {
    if (!namespaceAllowlist) return hiddenNamespaces;
    return new Set(
      availableNamespaces.filter((ns) => !namespaceAllowlist.has(ns)),
    );
  }, [availableNamespaces, hiddenNamespaces, namespaceAllowlist]);

  const handleSetHiddenNamespaces = useCallback((nextHidden: Set<string>) => {
    setNamespaceAllowlist(null);
    setHiddenNamespaces(nextHidden);
  }, []);

  const handleSelectPreset = useCallback((preset: ViewPreset) => {
    setActivePreset(preset);
    setVisibleResourceTypes(new Set(PRESETS[preset]));
  }, []);

  const handleSetVisibleResourceTypes = useCallback((types: Set<string>) => {
    setActivePreset(null);
    setVisibleResourceTypes(types);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (activePreset && activePreset !== "workloads") {
      params.set("preset", activePreset);
    }
    if (selectedResourceId) {
      params.set("select", selectedResourceId);
      if (isolated) {
        params.set("isolate", "1");
      }
    }
    if (issuesOnly) {
      params.set("issues", "1");
    }
    if (
      availableNamespaces.length > 0 &&
      effectiveHiddenNamespaces.size > 0 &&
      effectiveHiddenNamespaces.size < availableNamespaces.length
    ) {
      const visibleNs = availableNamespaces.filter(
        (ns) => !effectiveHiddenNamespaces.has(ns),
      );
      params.set("ns", visibleNs.join(","));
    }

    const search = params.toString();
    const nextUrl = search
      ? `${window.location.pathname}?${search}`
      : window.location.pathname;
    window.history.replaceState(null, "", nextUrl);
  }, [
    activePreset,
    availableNamespaces,
    effectiveHiddenNamespaces,
    isolated,
    issuesOnly,
    selectedResourceId,
  ]);

  const { nodes, edges, bridgedAllEdges } = useMemo(() => {
    const baseNodes = allNodes.filter((node) => {
      if (!visibleResourceTypes.has(node.type)) return false;
      if (
        node.data.namespace &&
        effectiveHiddenNamespaces.has(node.data.namespace)
      ) {
        return false;
      }
      if (
        hideZeroReplicaSets &&
        node.type === "replicaSet" &&
        node.data.scaledToZero
      ) {
        return false;
      }
      return true;
    });

    const baseNodeIds = new Set(baseNodes.map((n) => n.id));
    const edgeMap = new Map<string, GraphEdge>();

    for (const edge of allEdges) {
      if (
        !hiddenEdgeTypes.has(edge.label) &&
        baseNodeIds.has(edge.source) &&
        baseNodeIds.has(edge.target)
      ) {
        edgeMap.set(edge.id, edge);
      }
    }

    if (
      (!visibleResourceTypes.has("replicaSet") || hideZeroReplicaSets) &&
      !hiddenEdgeTypes.has("owner")
    ) {
      const hiddenRsIds = new Set(
        allNodes
          .filter((n) => n.type === "replicaSet" && !baseNodeIds.has(n.id))
          .map((n) => n.id),
      );

      if (hiddenRsIds.size > 0) {
        const rsOwners = new Map<string, string[]>();
        const rsChildren = new Map<string, string[]>();
        for (const edge of allEdges) {
          if (edge.label !== "owner") continue;
          if (hiddenRsIds.has(edge.target)) {
            const list = rsOwners.get(edge.target) ?? [];
            list.push(edge.source);
            rsOwners.set(edge.target, list);
          }
          if (hiddenRsIds.has(edge.source)) {
            const list = rsChildren.get(edge.source) ?? [];
            list.push(edge.target);
            rsChildren.set(edge.source, list);
          }
        }

        for (const rsId of hiddenRsIds) {
          const owners = rsOwners.get(rsId) ?? [];
          const children = rsChildren.get(rsId) ?? [];
          for (const ownerId of owners) {
            if (!baseNodeIds.has(ownerId)) continue;
            for (const childId of children) {
              if (!baseNodeIds.has(childId)) continue;
              const synthetic = createEdge({
                source: ownerId,
                target: childId,
                type: "owner",
              });
              edgeMap.set(synthetic.id, synthetic);
            }
          }
        }
      }
    }

    let currentNodes = baseNodes;
    let currentEdges = Array.from(edgeMap.values());

    if (issuesOnly) {
      const issueIds = new Set(
        currentNodes
          .filter(
            (n) => n.data.health === "error" || n.data.health === "warning",
          )
          .map((n) => n.id),
      );
      const keepIds = new Set(issueIds);
      for (const edge of currentEdges) {
        if (issueIds.has(edge.source) || issueIds.has(edge.target)) {
          keepIds.add(edge.source);
          keepIds.add(edge.target);
        }
      }
      currentNodes = currentNodes.filter((n) => keepIds.has(n.id));
      currentEdges = currentEdges.filter(
        (e) => keepIds.has(e.source) && keepIds.has(e.target),
      );
    }

    const activeNodeMap = new Map(currentNodes.map((n) => [n.id, n]));

    if (isolated && selectedResourceId && activeNodeMap.has(selectedResourceId)) {
      const adj = new Map<string, string[]>();
      for (const edge of currentEdges) {
        const sList = adj.get(edge.source) ?? [];
        sList.push(edge.target);
        adj.set(edge.source, sList);
        const tList = adj.get(edge.target) ?? [];
        tList.push(edge.source);
        adj.set(edge.target, tList);
      }

      const visited = new Set<string>([selectedResourceId]);
      const queue: string[] = [selectedResourceId];
      while (queue.length > 0) {
        const curr = queue.shift()!;
        const currNode = activeNodeMap.get(curr);
        if (
          curr !== selectedResourceId &&
          currNode &&
          (currNode.type === "namespace" || currNode.type === "node")
        ) {
          continue;
        }
        for (const neighbor of adj.get(curr) ?? []) {
          if (!visited.has(neighbor)) {
            visited.add(neighbor);
            queue.push(neighbor);
          }
        }
      }

      currentNodes = currentNodes.filter((n) => visited.has(n.id));
      currentEdges = currentEdges.filter(
        (e) => visited.has(e.source) && visited.has(e.target),
      );
    }

    return {
      nodes: currentNodes,
      edges: currentEdges,
      bridgedAllEdges: Array.from(edgeMap.values()),
    };
  }, [
    allEdges,
    allNodes,
    effectiveHiddenNamespaces,
    hiddenEdgeTypes,
    hideZeroReplicaSets,
    isolated,
    issuesOnly,
    selectedResourceId,
    visibleResourceTypes,
  ]);

  const healthSummary = useMemo(() => {
    let healthy = 0;
    let warning = 0;
    let error = 0;
    let total = 0;
    for (const node of allNodes) {
      if (
        node.data.namespace &&
        effectiveHiddenNamespaces.has(node.data.namespace)
      ) {
        continue;
      }
      total += 1;
      if (node.data.health === "healthy") healthy += 1;
      else if (node.data.health === "warning") warning += 1;
      else if (node.data.health === "error") error += 1;
    }
    return { total, healthy, warning, error };
  }, [allNodes, effectiveHiddenNamespaces]);

  const relatedResources = useMemo<RelatedResourceItem[]>(() => {
    if (!selectedResourceId) return [];
    const nodeMap = new Map(allNodes.map((n) => [n.id, n]));
    const sourceEdges = bridgedAllEdges.length > 0 ? bridgedAllEdges : allEdges;
    const seen = new Set<string>();
    const items: RelatedResourceItem[] = [];

    for (const edge of sourceEdges) {
      if (edge.source === selectedResourceId) {
        const target = nodeMap.get(edge.target);
        if (target) {
          const key = `out|${edge.label}|${target.id}`;
          if (!seen.has(key)) {
            seen.add(key);
            items.push({
              id: target.id,
              label: target.data.label,
              resourceType: target.id.split(":")[0] || "Pod",
              edgeType: edge.label,
              direction: "out",
            });
          }
        }
      } else if (edge.target === selectedResourceId) {
        const source = nodeMap.get(edge.source);
        if (source) {
          const key = `in|${edge.label}|${source.id}`;
          if (!seen.has(key)) {
            seen.add(key);
            items.push({
              id: source.id,
              label: source.data.label,
              resourceType: source.id.split(":")[0] || "Pod",
              edgeType: edge.label,
              direction: "in",
            });
          }
        }
      }
    }

    return items.sort(
      (a, b) =>
        a.edgeType.localeCompare(b.edgeType) || a.label.localeCompare(b.label),
    );
  }, [allEdges, allNodes, bridgedAllEdges, selectedResourceId]);

  const applyDelta = useCallback((delta: Delta) => {
    const currentSelectedId = selectedResourceIdRef.current;

    if (delta.isSnapshot) {
      const nextNodes = delta.addedNodes.map(toGraphNode);
      const nextEdges = delta.addedEdges.map(createEdge);
      setAllNodes(nextNodes);
      setAllEdges(nextEdges);

      if (currentSelectedId) {
        const stillExists = delta.addedNodes.some(
          (n) => n.id === currentSelectedId,
        );
        if (!stillExists) {
          setSelectedResourceId(null);
          setIsolated(false);
        } else {
          setDetailRefreshKey((k) => k + 1);
        }
      }

      if (nextNodes.length === 0) {
        setInitialGraphRendered(true);
        setInitialLoading(false);
      }
      setReconnecting(false);
      return;
    }

    if (isEmptyDelta(delta)) {
      setInitialGraphRendered(true);
      setInitialLoading(false);
      setReconnecting(false);
      return;
    }

    if (currentSelectedId) {
      if (delta.removedNodes.includes(currentSelectedId)) {
        setSelectedResourceId(null);
        setIsolated(false);
      } else if (
        delta.modifiedNodes.some((n) => n.id === currentSelectedId)
      ) {
        setDetailRefreshKey((k) => k + 1);
      }
    }

    if (
      delta.addedNodes.length > 0 ||
      delta.modifiedNodes.length > 0 ||
      delta.removedNodes.length > 0
    ) {
      const addedNodes = delta.addedNodes.map(toGraphNode);
      const addedNodeMap = new Map(addedNodes.map((node) => [node.id, node]));
      const modifiedNodeMap = new Map(
        delta.modifiedNodes.map((node) => [node.id, node]),
      );
      const removedNodeSet = new Set(delta.removedNodes);

      setAllNodes((currentNodes) => {
        const nodeMap = new Map<string, GraphNode>();
        let changed = false;

        currentNodes.forEach((node) => {
          if (removedNodeSet.has(node.id)) {
            changed = true;
            return;
          }
          nodeMap.set(node.id, node);
        });

        addedNodeMap.forEach((node) => {
          nodeMap.set(node.id, node);
          changed = true;
        });

        modifiedNodeMap.forEach((modified, nodeId) => {
          const node = nodeMap.get(nodeId);
          if (!node) return;

          const nextNode = {
            ...toGraphNode(modified),
            position: node.position,
          };

          if (
            nextNode.type !== node.type ||
            nextNode.data.label !== node.data.label ||
            nextNode.data.icon !== node.data.icon ||
            nextNode.data.namespace !== node.data.namespace ||
            nextNode.data.health !== node.data.health ||
            nextNode.data.scaledToZero !== node.data.scaledToZero
          ) {
            nodeMap.set(nodeId, nextNode);
            changed = true;
          }
        });

        return changed ? Array.from(nodeMap.values()) : currentNodes;
      });
    }

    if (
      delta.addedEdges.length > 0 ||
      delta.removedEdges.length > 0 ||
      delta.removedNodes.length > 0
    ) {
      const addedEdges = delta.addedEdges.map((edge) => createEdge(edge));
      const removedEdgeKeys = new Set(delta.removedEdges.map(edgeKey));
      const removedNodeSet = new Set(delta.removedNodes);

      setAllEdges((currentEdges) => {
        const edgeMap = new Map(currentEdges.map((edge) => [edge.id, edge]));
        let changed = false;

        if (removedEdgeKeys.size > 0 || removedNodeSet.size > 0) {
          edgeMap.forEach((edge, id) => {
            const key = edgeKey({
              source: edge.source,
              target: edge.target,
              type: edge.label,
            });
            if (
              removedEdgeKeys.has(key) ||
              removedNodeSet.has(edge.source) ||
              removedNodeSet.has(edge.target)
            ) {
              edgeMap.delete(id);
              changed = true;
            }
          });
        }

        addedEdges.forEach((edge) => {
          edgeMap.set(edge.id, edge);
          changed = true;
        });

        return changed ? Array.from(edgeMap.values()) : currentEdges;
      });
    }

    setReconnecting(false);
  }, []);

  useEffect(() => {
    let eventSource: EventSource | null = null;
    let reconnectTimeout: number | null = null;
    let isMounted = true;

    const flushPendingDeltas = () => {
      deltaFlushTimeoutRef.current = null;
      if (!isMounted || pendingDeltasRef.current.length === 0) return;

      const delta = mergeDeltas(pendingDeltasRef.current);
      pendingDeltasRef.current = [];
      applyDelta(delta);
    };

    const scheduleDeltaFlush = () => {
      if (deltaFlushTimeoutRef.current !== null) return;

      deltaFlushTimeoutRef.current = window.setTimeout(flushPendingDeltas, 150);
    };

    const connect = (attempt: number = 0) => {
      if (!isMounted) return;

      const apiUrl = import.meta.env.VITE_API_URL || "";
      eventSource = new EventSource(`${apiUrl}/events`);

      eventSource.onopen = () => {
        if (!isMounted) return;
        setReconnectAttempt(0);
        console.log("Connected to cluster");
      };

      eventSource.onerror = (err) => {
        console.error("EventSource failed:", err);
        if (!isMounted) return;

        setInitialLoading(false);
        eventSource?.close();

        const backoffDelay = Math.min(1000 * Math.pow(2, attempt), 30000);
        const nextAttempt = attempt + 1;

        setReconnecting(true);
        setReconnectAttempt(nextAttempt);

        console.log(
          `Reconnecting in ${backoffDelay / 1000}s (attempt ${nextAttempt})...`,
        );

        reconnectTimeout = setTimeout(() => {
          if (isMounted) {
            connect(nextAttempt);
          }
        }, backoffDelay);
      };

      eventSource.onmessage = (event) => {
        if (!isMounted) return;
        const delta = JSON.parse(event.data) as Delta;
        pendingDeltasRef.current.push(delta);
        scheduleDeltaFlush();
      };
    };

    connect();

    return () => {
      isMounted = false;
      setInitialLoading(false);
      setReconnecting(false);
      if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
      }
      if (deltaFlushTimeoutRef.current !== null) {
        window.clearTimeout(deltaFlushTimeoutRef.current);
      }
      eventSource?.close();
    };
  }, [applyDelta]);

  const handleSelectNode = useCallback((nodeId: string) => {
    focusSeqRef.current += 1;
    setSelectedResourceId(nodeId);
    setFocusRequest({ nodeId, seq: focusSeqRef.current });
    setMobileFiltersOpen(false);
  }, []);

  const handleCloseDetails = useCallback(() => {
    setSelectedResourceId(null);
    setIsolated(false);
  }, []);

  const handleInitialRenderComplete = useCallback(() => {
    setInitialGraphRendered(true);
    setInitialLoading(false);
  }, []);

  const handleBackgroundClick = useCallback(() => {
    if (!isolatedRef.current) {
      setSelectedResourceId(null);
    }
  }, []);

  const hasCustomFilters =
    activePreset !== "workloads" ||
    effectiveHiddenNamespaces.size > 0 ||
    hiddenEdgeTypes.size > 0 ||
    issuesOnly ||
    !hideZeroReplicaSets;

  return (
    <div className="relative h-screen w-screen overflow-hidden">
      <D3GraphCanvas
        nodes={nodes}
        edges={edges}
        selectedNodeId={selectedResourceId}
        focusRequest={focusRequest}
        onNodeClick={setSelectedResourceId}
        onBackgroundClick={handleBackgroundClick}
        onInitialRenderComplete={handleInitialRenderComplete}
      />

      {isolated && selectedResourceId && (
        <button
          type="button"
          onClick={() => setIsolated(false)}
          className="absolute top-3 left-1/2 z-30 -translate-x-1/2 rounded-full border border-blue-400/40 bg-blue-500/20 px-3 py-1.5 text-xs font-medium text-blue-100 shadow-xl backdrop-blur-md hover:bg-blue-500/30"
        >
          Isolated view · Show all
        </button>
      )}

      <div className="absolute inset-x-3 top-3 z-20 flex flex-col gap-2 sm:inset-x-auto sm:left-4 sm:top-4 sm:w-96">
        <ResourceSearch nodes={nodes} onSelectNode={handleSelectNode} />
        {selectedResourceId && (
          <ResourceDetailPanel
            resourceId={selectedResourceId}
            refreshKey={detailRefreshKey}
            relatedResources={relatedResources}
            onSelectNode={handleSelectNode}
            isolated={isolated}
            onToggleIsolate={() => setIsolated((prev) => !prev)}
            onClose={handleCloseDetails}
            className="hidden sm:flex"
          />
        )}
      </div>

      <div className="absolute right-4 top-4 hidden flex-col items-end gap-2 sm:flex">
        <button
          type="button"
          onClick={() => setDesktopFiltersOpen((isOpen) => !isOpen)}
          className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-zinc-950/80 px-3 py-2 text-xs font-semibold text-white shadow-2xl backdrop-blur-xl transition-colors hover:bg-zinc-900/90"
          aria-expanded={desktopFiltersOpen}
        >
          <svg
            className="h-3.5 w-3.5 text-white/70"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M2 3.5h12L9.5 8.5v4l-3 1.5v-5.5L2 3.5z" />
          </svg>
          <span>Filter</span>
          {hasCustomFilters && (
            <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
          )}
        </button>

        {desktopFiltersOpen && (
          <ResourceTypeFilter
            allNodes={allNodes}
            allEdges={allEdges}
            visibleResourceTypes={visibleResourceTypes}
            setVisibleResourceTypes={handleSetVisibleResourceTypes}
            hiddenEdgeTypes={hiddenEdgeTypes}
            setHiddenEdgeTypes={setHiddenEdgeTypes}
            namespaces={availableNamespaces}
            hiddenNamespaces={effectiveHiddenNamespaces}
            setHiddenNamespaces={handleSetHiddenNamespaces}
            activePreset={activePreset}
            onSelectPreset={handleSelectPreset}
            issuesOnly={issuesOnly}
            setIssuesOnly={setIssuesOnly}
            hideZeroReplicaSets={hideZeroReplicaSets}
            setHideZeroReplicaSets={setHideZeroReplicaSets}
          />
        )}
      </div>

      <div className="absolute bottom-16 right-3 z-20 flex items-center gap-2.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] text-white/80 shadow-xl backdrop-blur-md sm:bottom-4 sm:right-4">
        <span className="flex items-center gap-1.5">
          <span
            className={`h-2 w-2 rounded-full ${
              reconnecting ? "bg-amber-400 animate-pulse" : "bg-emerald-400"
            }`}
          />
          <span>{reconnecting ? "Reconnecting" : "Live"}</span>
        </span>
        <span className="text-white/20">|</span>
        <span className="tabular-nums text-white/70">
          {nodes.length}/{healthSummary.total}
        </span>
        {(healthSummary.warning > 0 || healthSummary.error > 0) && (
          <>
            <span className="text-white/20">|</span>
            <button
              type="button"
              onClick={() => setIssuesOnly((prev) => !prev)}
              className={`flex items-center gap-2 rounded px-1.5 py-0.5 transition-colors ${
                issuesOnly ? "bg-white/15 text-white" : "hover:bg-white/10"
              }`}
              title="Toggle issues only filter"
            >
              {healthSummary.warning > 0 && (
                <span className="tabular-nums text-amber-400">
                  {healthSummary.warning} warn
                </span>
              )}
              {healthSummary.error > 0 && (
                <span className="tabular-nums text-red-400">
                  {healthSummary.error} err
                </span>
              )}
            </button>
          </>
        )}
      </div>

      <div className="absolute inset-x-3 bottom-3 z-30 flex flex-col gap-2 sm:hidden">
        {selectedResourceId && (
          <ResourceDetailPanel
            resourceId={selectedResourceId}
            refreshKey={detailRefreshKey}
            relatedResources={relatedResources}
            onSelectNode={handleSelectNode}
            isolated={isolated}
            onToggleIsolate={() => setIsolated((prev) => !prev)}
            onClose={handleCloseDetails}
            className="max-h-[45vh] w-full"
          />
        )}

        {mobileFiltersOpen && (
          <ResourceTypeFilter
            allNodes={allNodes}
            allEdges={allEdges}
            visibleResourceTypes={visibleResourceTypes}
            setVisibleResourceTypes={handleSetVisibleResourceTypes}
            hiddenEdgeTypes={hiddenEdgeTypes}
            setHiddenEdgeTypes={setHiddenEdgeTypes}
            namespaces={availableNamespaces}
            hiddenNamespaces={effectiveHiddenNamespaces}
            setHiddenNamespaces={handleSetHiddenNamespaces}
            activePreset={activePreset}
            onSelectPreset={handleSelectPreset}
            issuesOnly={issuesOnly}
            setIssuesOnly={setIssuesOnly}
            hideZeroReplicaSets={hideZeroReplicaSets}
            setHideZeroReplicaSets={setHideZeroReplicaSets}
            className="max-h-[48vh] w-full"
          />
        )}

        <button
          type="button"
          onClick={() => setMobileFiltersOpen((isOpen) => !isOpen)}
          className="flex items-center gap-1.5 self-start rounded-xl border border-white/10 bg-zinc-950/80 px-3 py-2 text-xs font-semibold text-white shadow-2xl backdrop-blur-xl active:bg-zinc-900/90"
          aria-expanded={mobileFiltersOpen}
        >
          <svg
            className="h-3.5 w-3.5 text-white/70"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M2 3.5h12L9.5 8.5v4l-3 1.5v-5.5L2 3.5z" />
          </svg>
          <span>Filter</span>
          {hasCustomFilters && (
            <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
          )}
        </button>
      </div>

      {(initialLoading || !initialGraphRendered || reconnecting) && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 text-white">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-white" />
            <div className="text-sm font-semibold tracking-wide">
              {reconnecting ? `Reconnecting (${reconnectAttempt})` : "Loading"}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
