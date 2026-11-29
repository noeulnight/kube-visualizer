import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { useResourceDetail } from "@/hooks/useResourceDetail";
import { cn } from "@/lib/utils";
import { edgeTypeColors } from "@/types/graph";
import { formatAge, type ResourceData } from "@/types/resources";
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

function DetailSection({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 space-y-2 rounded-lg bg-background/45 px-3 py-2.5">
      <div className="flex min-w-0 items-center gap-1.5">
        <h3 className="truncate text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </h3>
        {count !== undefined && (
          <Badge
            variant="secondary"
            className="shrink-0 px-1.5 py-0 text-[10px] tabular-nums text-muted-foreground"
          >
            {count}
          </Badge>
        )}
      </div>
      <div>{children}</div>
    </section>
  );
}

function DetailRow({
  label,
  value,
  valueClassName,
}: {
  label: string;
  value: ReactNode;
  valueClassName?: string;
}) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-3 py-0.5 text-xs">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span
        className={cn(
          "min-w-0 truncate text-right text-foreground",
          valueClassName,
        )}
      >
        {value}
      </span>
    </div>
  );
}

function parseResourceId(resourceId: string): {
  resourceType: string;
  name: string;
} {
  const parts = resourceId.split(":");
  return {
    resourceType: parts[0] || "Resource",
    name: parts[parts.length - 1] || resourceId,
  };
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

  const fallback = parseResourceId(resourceId);
  const headerType = resource?.resourceType ?? fallback.resourceType;
  const headerName = resource?.raw.metadata?.name ?? fallback.name;

  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 w-full flex-col overflow-hidden bg-sidebar text-sidebar-foreground",
        className,
      )}
    >
      {/* Unified Header */}
      <div className="flex shrink-0 items-center gap-2.5 px-3 py-2.5">
        <ResourceIcon resourceType={headerType} className="h-7 w-7 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {headerType}
          </div>
          <div className="truncate text-sm font-semibold text-sidebar-foreground">
            {headerName}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {onToggleIsolate && (
            <Button
              variant={isolated ? "default" : "outline"}
              size="xs"
              onClick={onToggleIsolate}
            >
              {isolated ? "Show All" : "Isolate"}
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close details"
            className="h-8 w-8 text-muted-foreground hover:text-foreground md:h-7 md:w-7"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
      <Separator className="bg-border/40" />

      {/* Content */}
      <ScrollArea className="min-h-0 flex-1">
        {loading && (
          <div className="flex h-64 items-center justify-center text-xs text-muted-foreground">
            Loading...
          </div>
        )}

        {error && (
          <div className="p-3">
            <div className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-xs text-destructive-foreground">
              Error: {error.message}
            </div>
          </div>
        )}

        {resource && !loading && !error && (
          <div className="space-y-2.5 px-3 py-2.5">
            <ResourceSections resource={resource} />

            {relatedResources.length > 0 && (
              <DetailSection
                title="Related Resources"
                count={relatedResources.length}
              >
                <div className="-mx-1.5 space-y-0.5">
                  {relatedResources.map((item) => (
                    <Button
                      key={`${item.direction}:${item.edgeType}:${item.id}`}
                      variant="ghost"
                      size="sm"
                      onClick={() => onSelectNode?.(item.id)}
                      className="h-auto w-full min-w-0 justify-start gap-2 overflow-hidden rounded-md px-1.5 py-2 text-left hover:bg-sidebar-accent hover:text-sidebar-accent-foreground md:py-1.5"
                    >
                      <span className="text-[10px] text-muted-foreground">
                        {item.direction === "out" ? "→" : "←"}
                      </span>
                      <ResourceIcon
                        resourceType={item.resourceType}
                        className="h-4 w-4 shrink-0"
                      />
                      <span className="min-w-0 flex-1 truncate text-xs font-normal text-foreground">
                        {item.label}
                      </span>
                      <Badge
                        variant="outline"
                        className="shrink-0 gap-1 px-1.5 py-0 text-[10px] font-normal text-muted-foreground"
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{
                            backgroundColor:
                              edgeTypeColors[item.edgeType] ?? "#64748b",
                          }}
                        />
                        {item.edgeType}
                      </Badge>
                    </Button>
                  ))}
                </div>
              </DetailSection>
            )}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}

function ResourceSections({ resource }: { resource: ResourceData }) {
  const metadata = resource.raw.metadata || {};
  const spec = resource.raw.spec || {};
  const status = resource.raw.status || {};

  const hasOverviewDetails = Boolean(
    metadata.namespace || metadata.creationTimestamp || metadata.uid,
  );
  const hasStatus =
    Object.keys(status).filter((v) => v !== "loadBalancer").length > 0;
  const hasContainers =
    resource.resourceType === "Pod" &&
    Array.isArray(status.containerStatuses) &&
    status.containerStatuses.length > 0;
  const hasPorts =
    resource.resourceType === "Service" &&
    Array.isArray(spec.ports) &&
    spec.ports.length > 0;
  const hasSpecInfo =
    hasPorts ||
    resource.resourceType === "Deployment" ||
    resource.resourceType === "CronJob" ||
    resource.resourceType === "Job" ||
    resource.resourceType === "HorizontalPodAutoscaler";
  const labelEntries = metadata.labels ? Object.entries(metadata.labels) : [];
  const dataEntries =
    resource.resourceType === "ConfigMap" && resource.raw.data
      ? Object.entries(resource.raw.data)
      : [];

  const statusReplicaFields = [
    ["availableReplicas", status.availableReplicas],
    ["readyReplicas", status.readyReplicas],
    ["replicas", status.replicas],
    ["fullyLabeledReplicas", status.fullyLabeledReplicas],
    ["observedGeneration", status.observedGeneration],
  ] as const;
  const hasPrimaryStatus =
    Boolean(status.phase) ||
    statusReplicaFields.some(([, val]) => val !== undefined);

  const phaseColor =
    status.phase === "Running" || status.phase === "Active"
      ? "font-semibold text-emerald-400"
      : status.phase === "Pending"
        ? "font-semibold text-amber-400"
        : status.phase === "Failed"
          ? "font-semibold text-red-400"
          : "font-semibold text-foreground";

  return (
    <>
      <DetailSection title="Overview">
        {!hasOverviewDetails && metadata.name && (
          <DetailRow label="Name" value={metadata.name} />
        )}
        {metadata.namespace && (
          <DetailRow label="Namespace" value={metadata.namespace} />
        )}
        {metadata.creationTimestamp && (
          <DetailRow
            label="Age"
            value={formatAge(metadata.creationTimestamp)}
            valueClassName="tabular-nums"
          />
        )}
        {metadata.uid && <DetailRow label="UID" value={metadata.uid} />}
      </DetailSection>

      {hasStatus && (
        <DetailSection title="Status">
          {status.phase && (
            <DetailRow
              label="Phase"
              value={status.phase}
              valueClassName={phaseColor}
            />
          )}
          {statusReplicaFields.map(([label, val]) =>
            val !== undefined ? (
              <DetailRow
                key={label}
                label={label}
                value={val}
                valueClassName="tabular-nums"
              />
            ) : null,
          )}
          {Array.isArray(status.conditions) &&
            status.conditions.length > 0 && (
              <div className={cn("space-y-0.5", hasPrimaryStatus && "mt-2")}>
                <div className="pb-0.5 text-[10px] font-medium text-muted-foreground">
                  Conditions
                </div>
                {status.conditions.map((condition, idx) => (
                  <DetailRow
                    key={idx}
                    label={condition.type || "-"}
                    value={condition.status || "-"}
                    valueClassName={
                      condition.status === "True"
                        ? "font-medium text-emerald-400"
                        : "font-medium text-red-400"
                    }
                  />
                ))}
              </div>
            )}
        </DetailSection>
      )}

      {hasSpecInfo && (
        <>
          {hasPorts && spec.ports && (
            <DetailSection title="Ports">
              {spec.ports.map((port, idx) => (
                <DetailRow
                  key={idx}
                  label={port.name || `Port ${idx + 1}`}
                  value={`${port.port}${port.targetPort ? ` → ${port.targetPort}` : ""} / ${port.protocol || "TCP"}`}
                  valueClassName="tabular-nums"
                />
              ))}
            </DetailSection>
          )}

          {resource.resourceType === "Deployment" && (
            <DetailSection title="Deployment">
              <DetailRow
                label="Replicas"
                value={`${status.readyReplicas || 0} / ${spec.replicas || 0}`}
                valueClassName="tabular-nums"
              />
              <DetailRow
                label="Strategy"
                value={spec.strategy?.type || "RollingUpdate"}
              />
            </DetailSection>
          )}

          {resource.resourceType === "CronJob" && (
            <DetailSection title="Schedule">
              <DetailRow
                label="Cron"
                value={spec.schedule || "-"}
                valueClassName="tabular-nums"
              />
            </DetailSection>
          )}

          {resource.resourceType === "Job" && (
            <DetailSection title="Job Status">
              <DetailRow
                label="Active"
                value={status.active ?? 0}
                valueClassName="tabular-nums"
              />
              <DetailRow
                label="Succeeded"
                value={status.succeeded ?? 0}
                valueClassName="tabular-nums text-emerald-400"
              />
              <DetailRow
                label="Failed"
                value={status.failed ?? 0}
                valueClassName="tabular-nums text-red-400"
              />
            </DetailSection>
          )}

          {resource.resourceType === "HorizontalPodAutoscaler" && (
            <DetailSection title="Autoscaler">
              {spec.scaleTargetRef?.name && (
                <DetailRow
                  label="Target"
                  value={`${spec.scaleTargetRef.kind}/${spec.scaleTargetRef.name}`}
                />
              )}
              <DetailRow
                label="Replicas"
                value={`${status.currentReplicas ?? 0} / ${status.desiredReplicas ?? 0}`}
                valueClassName="tabular-nums"
              />
              <DetailRow
                label="Min / Max"
                value={`${spec.minReplicas ?? 1} / ${spec.maxReplicas ?? "-"}`}
                valueClassName="tabular-nums"
              />
            </DetailSection>
          )}
        </>
      )}

      {hasContainers && status.containerStatuses && (
        <DetailSection
          title="Containers"
          count={status.containerStatuses.length}
        >
          <div className="divide-y divide-border/40">
            {status.containerStatuses.map((container, idx) => (
              <div
                key={idx}
                className="py-2 first:pt-0 last:pb-0"
              >
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-xs font-medium text-foreground">
                    {container.name}
                  </span>
                  <Badge
                    variant="outline"
                    className={cn(
                      "shrink-0",
                      container.ready
                        ? "border-emerald-500/30 text-emerald-400"
                        : "border-red-500/30 text-red-400",
                    )}
                  >
                    {container.ready ? "Ready" : "Not Ready"}
                  </Badge>
                </div>
                <div className="mt-1 truncate text-[11px] text-muted-foreground">
                  {container.image}
                </div>
                <div className="mt-1 text-[11px] tabular-nums text-muted-foreground">
                  Restarts: {container.restartCount}
                </div>
              </div>
            ))}
          </div>
        </DetailSection>
      )}

      {labelEntries.length > 0 && (
        <DetailSection title="Labels" count={labelEntries.length}>
          <div className="flex flex-wrap gap-1">
            {labelEntries.map(([key, value]) => (
              <Badge
                key={key}
                variant="secondary"
                className="max-w-full whitespace-normal break-all font-normal"
              >
                {key}: {value as string}
              </Badge>
            ))}
          </div>
        </DetailSection>
      )}

      {dataEntries.length > 0 && (
        <DetailSection title="Data Keys" count={dataEntries.length}>
          <div className="divide-y divide-border/40">
            {dataEntries.map(([key, value]) => (
              <div
                key={key}
                className="py-2 text-xs first:pt-0 last:pb-0"
              >
                <div className="mb-0.5 truncate font-medium text-foreground">
                  {key}
                </div>
                <div className="max-h-20 overflow-y-auto break-all text-[10px] tabular-nums text-muted-foreground no-scrollbar">
                  {value as string}
                </div>
              </div>
            ))}
          </div>
        </DetailSection>
      )}
    </>
  );
}
