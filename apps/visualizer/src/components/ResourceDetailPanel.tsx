import { useResourceDetail } from "../hooks/useResourceDetail";
import { edgeTypeColors } from "../types/graph";
import { formatAge, type ResourceData } from "../types/resources";
import ResourceIcon from "./ResourceIcon";

export interface RelatedResourceItem {
  id: string;
  label: string;
  resourceType: string;
  edgeType: string;
  direction: "out" | "in";
}

interface ResourceDetailPanelProps {
  resourceId: string | null;
  refreshKey?: number;
  relatedResources?: RelatedResourceItem[];
  onSelectNode?: (nodeId: string) => void;
  isolated?: boolean;
  onToggleIsolate?: () => void;
  onClose: () => void;
  className?: string;
}

export default function ResourceDetailPanel({
  resourceId,
  refreshKey = 0,
  relatedResources = [],
  onSelectNode,
  isolated = false,
  onToggleIsolate,
  onClose,
  className = "",
}: ResourceDetailPanelProps) {
  const { resource, loading, error } = useResourceDetail(
    resourceId,
    refreshKey,
  );

  if (!resourceId) return null;

  return (
    <div
      className={`flex max-h-[85vh] w-full flex-col overflow-hidden rounded-lg border border-white/10 bg-white/5 shadow-xl backdrop-blur-md sm:w-96 ${className}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b border-white/10 flex-shrink-0">
        <h2 className="text-white text-sm font-semibold">Resource Details</h2>
        <div className="flex items-center gap-1.5">
          {onToggleIsolate && (
            <button
              type="button"
              onClick={onToggleIsolate}
              className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors border ${
                isolated
                  ? "border-blue-400/50 bg-blue-500/25 text-blue-200 hover:bg-blue-500/35"
                  : "border-white/15 bg-white/5 text-white/75 hover:bg-white/15 hover:text-white"
              }`}
            >
              {isolated ? "Show All" : "Isolate"}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="text-white/70 hover:text-white transition-colors p-1 hover:bg-white/10 rounded"
            aria-label="Close details"
          >
          <svg
            className="w-4 h-4"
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
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto no-scrollbar">
        {loading && (
          <div className="flex items-center justify-center h-64">
            <div className="text-white/70">Loading...</div>
          </div>
        )}

        {error && (
          <div className="p-4">
            <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 text-red-400">
              Error: {error.message}
            </div>
          </div>
        )}

        {resource && !loading && !error && (
          <>
            {/* Resource Header */}
            <div className="p-3 border-b border-white/10 flex-shrink-0">
              <div className="flex items-center gap-2">
                <ResourceIcon
                  resourceType={resource.resourceType}
                  className="w-8 h-8"
                />
                <div className="flex-1 min-w-0">
                  <div className="text-[10px] text-white/50 uppercase tracking-wide font-semibold">
                    {resource.resourceType}
                  </div>
                  <div className="text-sm font-bold text-white truncate">
                    {resource.raw.metadata?.name}
                  </div>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="p-3 space-y-3">
              <OverviewTab resource={resource} />
              {relatedResources.length > 0 && (
                <div className="bg-white/5 rounded-lg p-2 border border-white/10">
                  <h3 className="text-white font-semibold text-[10px] mb-2 uppercase tracking-wide">
                    Related Resources ({relatedResources.length})
                  </h3>
                  <div className="space-y-1 max-h-48 overflow-y-auto no-scrollbar">
                    {relatedResources.map((item) => (
                      <button
                        key={`${item.direction}:${item.edgeType}:${item.id}`}
                        type="button"
                        onClick={() => onSelectNode?.(item.id)}
                        className="w-full flex items-center gap-2 rounded bg-white/5 hover:bg-white/10 p-1.5 text-left transition-colors"
                      >
                        <span className="text-[10px] text-white/50">
                          {item.direction === "out" ? "→" : "←"}
                        </span>
                        <ResourceIcon
                          resourceType={item.resourceType}
                          className="w-4 h-4 flex-shrink-0"
                        />
                        <span className="flex-1 truncate text-xs text-white">
                          {item.label}
                        </span>
                        <span
                          className="rounded-full px-1.5 py-0.5 text-[9px] text-white border border-white/10 flex-shrink-0"
                          style={{
                            backgroundColor: `${edgeTypeColors[item.edgeType] ?? "#64748b"}33`,
                          }}
                        >
                          {item.edgeType}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function OverviewTab({ resource }: { resource: ResourceData }) {
  const metadata = resource.raw.metadata || {};
  const spec = resource.raw.spec || {};
  const status = resource.raw.status || {};

  return (
    <div className="space-y-3">
      {/* Basic Info */}
      <div className="bg-white/5 rounded-lg p-2 border border-white/10">
        <h3 className="text-white font-semibold text-[10px] mb-2 uppercase tracking-wide">
          Basic Information
        </h3>
        <div className="space-y-1 text-xs">
          <div className="flex justify-between">
            <span className="text-white/60">Name</span>
            <span className="text-white text-right">
              {metadata.name}
            </span>
          </div>
          {metadata.namespace && (
            <div className="flex justify-between">
              <span className="text-white/60">Namespace</span>
              <span className="text-white">{metadata.namespace}</span>
            </div>
          )}
          {metadata.creationTimestamp && (
            <div className="flex justify-between">
              <span className="text-white/60">Age</span>
              <span className="text-white tabular-nums">
                {formatAge(metadata.creationTimestamp)}
              </span>
            </div>
          )}
          {metadata.uid && (
            <div className="flex justify-between">
              <span className="text-white/60">UID</span>
              <span className="text-white text-xs truncate max-w-xs">
                {metadata.uid}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Labels */}
      {metadata.labels && Object.keys(metadata.labels).length > 0 && (
        <div className="bg-white/5 rounded-lg p-2 border border-white/10">
          <h3 className="text-white font-semibold text-[10px] mb-2 uppercase tracking-wide">
            Labels
          </h3>
          <div className="flex flex-wrap gap-1">
            {Object.entries(metadata.labels).map(([key, value]) => (
              <span
                key={key}
                className="px-2 py-0.5 bg-blue-500/20 text-blue-300 rounded-full text-[10px] border border-blue-500/30 break-all"
              >
                {key}: {value as string}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Status */}
      {Object.keys(status).filter((v) => v !== "loadBalancer").length > 0 && (
        <div className="bg-white/5 rounded-lg p-2 border border-white/10">
          <h3 className="text-white font-semibold text-[10px] mb-2 uppercase tracking-wide">
            Status
          </h3>
          <div className="space-y-1 text-xs">
            {status.phase && (
              <div className="flex justify-between text-[10px] bg-white/5 p-1 rounded">
                <span className="text-white/70">Phase</span>
                <span
                  className={`font-semibold ${
                    status.phase === "Running" || status.phase === "Active"
                      ? "text-green-400"
                      : status.phase === "Pending"
                        ? "text-yellow-400"
                        : status.phase === "Failed"
                          ? "text-red-400"
                          : "text-white"
                  }`}
                >
                  {status.phase}
                </span>
              </div>
            )}
            {status.availableReplicas !== undefined && (
              <div className="flex justify-between text-[10px] bg-white/5 p-1 rounded">
                <span className="text-white/70">availableReplicas</span>
                <span className="text-white">{status.availableReplicas}</span>
              </div>
            )}
            {status.fullyLabeledReplicas !== undefined && (
              <div className="flex justify-between text-[10px] bg-white/5 p-1 rounded">
                <span className="text-white/70">fullyLabeledReplicas</span>
                <span className="text-white">
                  {status.fullyLabeledReplicas}
                </span>
              </div>
            )}
            {status.observedGeneration !== undefined && (
              <div className="flex justify-between text-[10px] bg-white/5 p-1 rounded">
                <span className="text-white/70">observedGeneration</span>
                <span className="text-white">{status.observedGeneration}</span>
              </div>
            )}
            {status.readyReplicas !== undefined && (
              <div className="flex justify-between text-[10px] bg-white/5 p-1 rounded">
                <span className="text-white/70">readyReplicas</span>
                <span className="text-white">{status.readyReplicas}</span>
              </div>
            )}
            {status.replicas !== undefined && (
              <div className="flex justify-between text-[10px] bg-white/5 p-1 rounded">
                <span className="text-white/70">replicas</span>
                <span className="text-white">{status.replicas}</span>
              </div>
            )}
            {Array.isArray(status?.conditions) && (
              <div>
                <span className="text-white/60 block mb-1 text-[10px]">
                  Conditions
                </span>
                <div className="space-y-0.5">
                  {status.conditions.map((condition, idx) => (
                    <div
                      key={idx}
                      className="flex justify-between text-[10px] bg-white/5 p-1 rounded"
                    >
                      <span className="text-white/70">{condition.type}</span>
                      <span
                        className={
                          condition.status === "True"
                            ? "text-green-400"
                            : "text-red-400"
                        }
                      >
                        {condition.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Resource-specific details */}
      {resource.resourceType === "Pod" && status.containerStatuses && (
        <div className="bg-white/5 rounded-lg p-2 border border-white/10">
          <h3 className="text-white font-semibold text-[10px] mb-2 uppercase tracking-wide">
            Containers
          </h3>
          <div className="space-y-2">
            {status.containerStatuses.map((container, idx) => (
              <div
                key={idx}
                className="bg-white/5 p-3 rounded border border-white/10"
              >
                <div className="flex justify-between items-center">
                  <span className="text-white text-sm">
                    {container.name}
                  </span>
                  <span
                    className={`text-xs px-2 py-1 rounded ${
                      container.ready
                        ? "bg-green-500/20 text-green-400"
                        : "bg-red-500/20 text-red-400"
                    }`}
                  >
                    {container.ready ? "Ready" : "Not Ready"}
                  </span>
                </div>
                <div className="text-xs text-white/60 mt-1 truncate">
                  {container.image}
                </div>
                <div className="text-xs text-white/50 mt-1 tabular-nums">
                  Restarts: {container.restartCount}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {resource.resourceType === "Service" && spec.ports && (
        <div className="bg-white/5 rounded-lg p-2 border border-white/10">
          <h3 className="text-white font-semibold text-[10px] mb-2 uppercase tracking-wide">
            Ports
          </h3>
          <div className="space-y-2">
            {spec.ports.map((port, idx) => (
              <div
                key={idx}
                className="flex justify-between text-[10px] bg-white/5 p-1 rounded"
              >
                <span className="text-white/70">
                  {port.name || `Port ${idx + 1}`}
                </span>
                <span className="text-white tabular-nums">
                  {port.port}
                  {port.targetPort && ` → ${port.targetPort}`} /{" "}
                  {port.protocol || "TCP"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {resource.resourceType === "Deployment" && (
        <div className="bg-white/5 rounded-lg p-2 border border-white/10">
          <h3 className="text-white font-semibold text-[10px] mb-2 uppercase tracking-wide">
            Deployment Info
          </h3>
          <div className="space-y-2 text-[10px]">
            <div className="flex justify-between">
              <span className="text-white/60">Replicas</span>
              <span className="text-white tabular-nums">
                {status.readyReplicas || 0} / {spec.replicas || 0}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/60">Strategy</span>
              <span className="text-white">
                {spec.strategy?.type || "RollingUpdate"}
              </span>
            </div>
          </div>
        </div>
      )}

      {resource.resourceType === "CronJob" && (
        <div className="bg-white/5 rounded-lg p-2 border border-white/10">
          <h3 className="text-white font-semibold text-[10px] mb-2 uppercase tracking-wide">
            CronJob Info
          </h3>
          <div className="space-y-1 text-[10px]">
            <div className="flex justify-between">
              <span className="text-white/60">Schedule</span>
              <span className="text-white tabular-nums">
                {spec.schedule || "-"}
              </span>
            </div>
          </div>
        </div>
      )}

      {resource.resourceType === "Job" && (
        <div className="bg-white/5 rounded-lg p-2 border border-white/10">
          <h3 className="text-white font-semibold text-[10px] mb-2 uppercase tracking-wide">
            Job Status
          </h3>
          <div className="space-y-1 text-[10px]">
            <div className="flex justify-between">
              <span className="text-white/60">Active</span>
              <span className="text-white tabular-nums">{status.active ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/60">Succeeded</span>
              <span className="text-green-400 tabular-nums">
                {status.succeeded ?? 0}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/60">Failed</span>
              <span className="text-red-400 tabular-nums">{status.failed ?? 0}</span>
            </div>
          </div>
        </div>
      )}

      {resource.resourceType === "HorizontalPodAutoscaler" && (
        <div className="bg-white/5 rounded-lg p-2 border border-white/10">
          <h3 className="text-white font-semibold text-[10px] mb-2 uppercase tracking-wide">
            Autoscaler Info
          </h3>
          <div className="space-y-1 text-[10px]">
            {spec.scaleTargetRef?.name && (
              <div className="flex justify-between">
                <span className="text-white/60">Target</span>
                <span className="text-white">
                  {spec.scaleTargetRef.kind}/{spec.scaleTargetRef.name}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-white/60">Replicas</span>
              <span className="text-white tabular-nums">
                {status.currentReplicas ?? 0} / {status.desiredReplicas ?? 0}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/60">Min / Max</span>
              <span className="text-white tabular-nums">
                {spec.minReplicas ?? 1} / {spec.maxReplicas ?? "-"}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ConfigMap Data */}
      {resource.resourceType === "ConfigMap" &&
        resource.raw.data &&
        Object.keys(resource.raw.data).length > 0 && (
          <div className="bg-white/5 rounded-lg p-2 border border-white/10">
            <h3 className="text-white font-semibold text-[10px] mb-2 uppercase tracking-wide">
              Data Keys
            </h3>
            <div className="space-y-1">
              {Object.entries(resource.raw.data).map(([key, value]) => (
                <div
                  key={key}
                  className="text-xs bg-white/5 p-2 rounded border border-white/10"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-white font-semibold overflow-hidden">
                      {key}
                    </span>
                  </div>
                  <div className="text-white/60 text-[10px] tabular-nums break-all max-h-20 overflow-y-auto no-scrollbar">
                    {value as string}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
    </div>
  );
}
