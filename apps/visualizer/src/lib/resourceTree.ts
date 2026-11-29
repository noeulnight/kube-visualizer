import type { GraphEdge, GraphNode } from "@/types/graph";

export interface TreeNodeItem {
  key: string;
  label: string;
  resourceType: string;
  icon: string;
  node: GraphNode | null;
  children: TreeNodeItem[];
  descendantCount: number;
  errorCount: number;
  warningCount: number;
  isVirtual?: boolean;
}

export interface ResourceTreeResult {
  roots: TreeNodeItem[];
  ancestorMap: Map<string, string[]>;
  branchKeys: string[];
  namespaceCount: number;
}

const TYPE_PRIORITY: Record<string, number> = {
  ingress: 1,
  service: 2,
  horizontalPodAutoscaler: 3,
  deployment: 4,
  statefulSet: 5,
  daemonSet: 6,
  cronJob: 7,
  job: 8,
  replicaSet: 9,
  pod: 10,
  endpointSlice: 11,
  persistentVolumeClaim: 12,
  configMap: 13,
  secret: 14,
  serviceAccount: 15,
  node: 16,
  persistentVolume: 17,
  namespace: 18,
};

const getNodeResourceType = (node: GraphNode): string =>
  node.id.split(":")[0] || node.type;

const sortGraphNodes = (a: GraphNode, b: GraphNode): number => {
  const priorityDiff =
    (TYPE_PRIORITY[a.type] ?? 99) - (TYPE_PRIORITY[b.type] ?? 99);
  if (priorityDiff !== 0) return priorityDiff;
  return a.data.label.localeCompare(b.data.label);
};

const isSameScope = (a: GraphNode, b: GraphNode): boolean => {
  if (a.type === "namespace" || b.type === "namespace") return false;
  if (!a.data.namespace && !b.data.namespace) return true;
  return Boolean(a.data.namespace) && a.data.namespace === b.data.namespace;
};

/**
 * Organizes filtered graph nodes and owner edges into a Cluster/Namespace → Owner → Resource tree.
 */
export function buildResourceTree(
  nodes: GraphNode[],
  edges: GraphEdge[],
): ResourceTreeResult {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const ownerOf = new Map<string, string>();
  const childrenOf = new Map<string, GraphNode[]>();

  for (const edge of edges) {
    if (edge.label !== "owner") continue;
    const parent = nodeById.get(edge.source);
    const child = nodeById.get(edge.target);
    if (!parent || !child || parent.id === child.id) continue;
    if (!isSameScope(parent, child)) continue;
    if (ownerOf.has(child.id)) continue;

    // Prevent cycles before attaching child under parent
    let createsCycle = false;
    let cursor: string | undefined = parent.id;
    while (cursor) {
      if (cursor === child.id) {
        createsCycle = true;
        break;
      }
      cursor = ownerOf.get(cursor);
    }
    if (createsCycle) continue;

    ownerOf.set(child.id, parent.id);
    const list = childrenOf.get(parent.id) ?? [];
    list.push(child);
    childrenOf.set(parent.id, list);
  }

  const ancestorMap = new Map<string, string[]>();
  const branchKeys: string[] = [];

  const buildBranch = (
    node: GraphNode,
    ancestors: string[],
  ): TreeNodeItem => {
    ancestorMap.set(node.id, ancestors);
    const rawChildren = (childrenOf.get(node.id) ?? []).slice().sort(sortGraphNodes);
    const nextAncestors = [...ancestors, node.id];
    const children = rawChildren.map((child) =>
      buildBranch(child, nextAncestors),
    );

    if (children.length > 0) {
      branchKeys.push(node.id);
    }

    const descendantCount = children.reduce(
      (sum, child) => sum + (child.node ? 1 : 0) + child.descendantCount,
      0,
    );
    const errorCount =
      (node.data.health === "error" ? 1 : 0) +
      children.reduce((sum, child) => sum + child.errorCount, 0);
    const warningCount =
      (node.data.health === "warning" ? 1 : 0) +
      children.reduce((sum, child) => sum + child.warningCount, 0);

    return {
      key: node.id,
      label: node.data.label,
      resourceType: getNodeResourceType(node),
      icon: node.data.icon,
      node,
      children,
      descendantCount,
      errorCount,
      warningCount,
    };
  };

  const roots: TreeNodeItem[] = [];

  // Cluster-scoped resources (e.g., Node, PersistentVolume)
  const clusterTopNodes = nodes
    .filter(
      (node) =>
        !node.data.namespace &&
        node.type !== "namespace" &&
        !ownerOf.has(node.id),
    )
    .sort(sortGraphNodes);

  if (clusterTopNodes.length > 0) {
    const clusterKey = "virtual:cluster";
    const children = clusterTopNodes.map((node) =>
      buildBranch(node, [clusterKey]),
    );
    branchKeys.push(clusterKey);

    roots.push({
      key: clusterKey,
      label: "Cluster",
      resourceType: "Cluster",
      icon: "node.svg",
      node: null,
      children,
      descendantCount: children.reduce(
        (sum, child) => sum + (child.node ? 1 : 0) + child.descendantCount,
        0,
      ),
      errorCount: children.reduce((sum, child) => sum + child.errorCount, 0),
      warningCount: children.reduce((sum, child) => sum + child.warningCount, 0),
      isVirtual: true,
    });
  }

  // Namespaced resources grouped by Namespace
  const namespaceNodeByName = new Map<string, GraphNode>();
  const topNodesByNamespace = new Map<string, GraphNode[]>();
  const namespaceNames = new Set<string>();

  for (const node of nodes) {
    if (node.type === "namespace") {
      namespaceNodeByName.set(node.data.label, node);
      namespaceNames.add(node.data.label);
      continue;
    }
    if (!node.data.namespace) continue;
    namespaceNames.add(node.data.namespace);
    if (!ownerOf.has(node.id)) {
      const list = topNodesByNamespace.get(node.data.namespace) ?? [];
      list.push(node);
      topNodesByNamespace.set(node.data.namespace, list);
    }
  }

  const sortedNamespaces = Array.from(namespaceNames).sort((a, b) =>
    a.localeCompare(b),
  );

  for (const nsName of sortedNamespaces) {
    const realNsNode = namespaceNodeByName.get(nsName) ?? null;
    const nsKey = realNsNode ? realNsNode.id : `virtual:ns:${nsName}`;
    if (realNsNode) {
      ancestorMap.set(realNsNode.id, []);
    }

    const topNodes = (topNodesByNamespace.get(nsName) ?? [])
      .slice()
      .sort(sortGraphNodes);
    const children = topNodes.map((node) => buildBranch(node, [nsKey]));

    if (children.length > 0) {
      branchKeys.push(nsKey);
    }

    const descendantCount = children.reduce(
      (sum, child) => sum + (child.node ? 1 : 0) + child.descendantCount,
      0,
    );
    const errorCount =
      (realNsNode?.data.health === "error" ? 1 : 0) +
      children.reduce((sum, child) => sum + child.errorCount, 0);
    const warningCount =
      (realNsNode?.data.health === "warning" ? 1 : 0) +
      children.reduce((sum, child) => sum + child.warningCount, 0);

    roots.push({
      key: nsKey,
      label: nsName,
      resourceType: "Namespace",
      icon: realNsNode?.data.icon ?? "ns.svg",
      node: realNsNode,
      children,
      descendantCount,
      errorCount,
      warningCount,
      ...(!realNsNode ? { isVirtual: true } : {}),
    });
  }

  return {
    roots,
    ancestorMap,
    branchKeys,
    namespaceCount: sortedNamespaces.length,
  };
}
