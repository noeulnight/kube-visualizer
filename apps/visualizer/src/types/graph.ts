export type NodeHealth = "healthy" | "warning" | "error" | "unknown";

export interface GraphNodeData {
  label: string;
  icon: string;
  namespace: string;
  health: NodeHealth;
  scaledToZero?: boolean;
}

export interface GraphNode {
  id: string;
  type: string;
  data: GraphNodeData;
  position: {
    x: number;
    y: number;
  };
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  animated: boolean;
  style: {
    stroke: string;
    strokeWidth: number;
  };
}

export const edgeTypeColors: Record<string, string> = {
  owner: "#f43f5e",
  contains: "#a855f7",
  "routes-to": "#06b6d4",
  "hosted-on": "#fb923c",
  "uses-secret": "#eab308",
  "uses-config": "#f59e0b",
  "uses-sa": "#8b5cf6",
  "uses-pvc": "#0ea5e9",
  "has-endpoints": "#38bdf8",
  targets: "#10b981",
  "binds-to": "#64748b",
  scales: "#ec4899",
};

export const graphNodeWidth = 24;
export const graphNodeHeight = 24;
