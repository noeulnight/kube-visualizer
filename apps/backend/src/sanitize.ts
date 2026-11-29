import * as k8s from "@kubernetes/client-node";
import {
  PublicCondition,
  PublicContainerStatus,
  PublicKubernetesResource,
  PublicResourceDetail,
  PublicResourceMetadata,
  PublicResourceSpec,
  PublicResourceStatus,
  PublicServicePort,
  ResourceData,
  ResourceType,
} from "./types";

const isSensitiveAnnotation = (key: string): boolean => {
  const lower = key.toLowerCase();
  return (
    lower.includes("last-applied-configuration") ||
    lower.includes("original-configuration") ||
    lower === "openshift.io/token-secret.value"
  );
};

const sanitizeObjectMeta = (metadata?: k8s.V1ObjectMeta): void => {
  if (!metadata) return;

  delete metadata.managedFields;

  if (metadata.annotations) {
    for (const key of Object.keys(metadata.annotations)) {
      if (isSensitiveAnnotation(key)) {
        delete metadata.annotations[key];
      }
    }
  }
};

const sanitizeContainers = (
  containers?: Array<{
    env?: k8s.V1EnvVar[] | undefined;
    args?: string[] | undefined;
    command?: string[] | undefined;
  }>,
): void => {
  if (!containers) return;

  for (const container of containers) {
    delete container.args;
    delete container.command;
    if (!container.env) continue;
    for (const envVar of container.env) {
      if (envVar.value !== undefined) {
        envVar.value = "[REDACTED]";
      }
    }
  }
};

const sanitizePodSpec = (podSpec?: k8s.V1PodSpec): void => {
  if (!podSpec) return;

  sanitizeContainers(podSpec.containers);
  sanitizeContainers(podSpec.initContainers);
  sanitizeContainers(podSpec.ephemeralContainers);
};

export const maskSensitiveData = (resource: ResourceData): ResourceData => {
  const masked = JSON.parse(JSON.stringify(resource)) as ResourceData;

  sanitizeObjectMeta(masked.raw.metadata);

  switch (masked.resourceType) {
    case ResourceType.Secret:
      delete masked.raw.data;
      delete masked.raw.stringData;
      break;

    case ResourceType.ConfigMap:
      if (masked.raw.data) {
        masked.raw.data = Object.fromEntries(
          Object.entries(masked.raw.data).map(([key, value]) => [
            key,
            `${typeof value === "string" ? Buffer.byteLength(value, "utf-8") : 0} bytes`,
          ]),
        );
      }
      if (masked.raw.binaryData) {
        masked.raw.binaryData = Object.fromEntries(
          Object.entries(masked.raw.binaryData).map(([key, value]) => [
            key,
            `${typeof value === "string" ? Buffer.from(value, "base64").length : 0} bytes`,
          ]),
        );
      }
      break;

    case ResourceType.Pod:
      sanitizePodSpec(masked.raw.spec);
      break;

    case ResourceType.Deployment:
    case ResourceType.ReplicaSet:
    case ResourceType.DaemonSet:
    case ResourceType.StatefulSet:
    case ResourceType.Job:
      sanitizeObjectMeta(masked.raw.spec?.template?.metadata);
      sanitizePodSpec(masked.raw.spec?.template?.spec);
      break;

    case ResourceType.CronJob:
      sanitizeObjectMeta(masked.raw.spec?.jobTemplate?.metadata);
      sanitizeObjectMeta(masked.raw.spec?.jobTemplate?.spec?.template?.metadata);
      sanitizePodSpec(masked.raw.spec?.jobTemplate?.spec?.template?.spec);
      break;
  }

  return masked;
};

interface RawStatusLike {
  phase?: unknown;
  availableReplicas?: unknown;
  fullyLabeledReplicas?: unknown;
  observedGeneration?: unknown;
  readyReplicas?: unknown;
  replicas?: unknown;
  active?: unknown;
  succeeded?: unknown;
  failed?: unknown;
  currentReplicas?: unknown;
  desiredReplicas?: unknown;
  conditions?: unknown;
}

const buildPublicMetadata = (
  meta?: k8s.V1ObjectMeta,
): PublicResourceMetadata | undefined => {
  if (!meta) return undefined;

  const result: PublicResourceMetadata = {};
  if (typeof meta.name === "string") result.name = meta.name;
  if (typeof meta.namespace === "string") result.namespace = meta.namespace;
  if (meta.creationTimestamp instanceof Date) {
    result.creationTimestamp = meta.creationTimestamp.toISOString();
  } else if (typeof meta.creationTimestamp === "string") {
    result.creationTimestamp = meta.creationTimestamp;
  }
  if (typeof meta.uid === "string") result.uid = meta.uid;
  if (meta.labels && Object.keys(meta.labels).length > 0) {
    result.labels = { ...meta.labels };
  }

  return Object.keys(result).length > 0 ? result : undefined;
};

const buildPublicStatus = (
  resource: ResourceData,
): PublicResourceStatus | undefined => {
  if (!("status" in resource.raw) || !resource.raw.status) {
    return undefined;
  }

  const rawStatus = resource.raw.status as RawStatusLike;
  const result: PublicResourceStatus = {};

  if (typeof rawStatus.phase === "string") result.phase = rawStatus.phase;
  if (typeof rawStatus.availableReplicas === "number") {
    result.availableReplicas = rawStatus.availableReplicas;
  }
  if (typeof rawStatus.fullyLabeledReplicas === "number") {
    result.fullyLabeledReplicas = rawStatus.fullyLabeledReplicas;
  }
  if (typeof rawStatus.observedGeneration === "number") {
    result.observedGeneration = rawStatus.observedGeneration;
  }
  if (typeof rawStatus.readyReplicas === "number") {
    result.readyReplicas = rawStatus.readyReplicas;
  }
  if (typeof rawStatus.replicas === "number") {
    result.replicas = rawStatus.replicas;
  }
  if (typeof rawStatus.active === "number") {
    result.active = rawStatus.active;
  }
  if (typeof rawStatus.succeeded === "number") {
    result.succeeded = rawStatus.succeeded;
  }
  if (typeof rawStatus.failed === "number") {
    result.failed = rawStatus.failed;
  }
  if (typeof rawStatus.currentReplicas === "number") {
    result.currentReplicas = rawStatus.currentReplicas;
  }
  if (typeof rawStatus.desiredReplicas === "number") {
    result.desiredReplicas = rawStatus.desiredReplicas;
  }

  if (Array.isArray(rawStatus.conditions)) {
    const conditions: PublicCondition[] = [];
    for (const cond of rawStatus.conditions) {
      if (!cond || typeof cond !== "object") continue;
      const c = cond as { type?: unknown; status?: unknown };
      const entry: PublicCondition = {};
      if (typeof c.type === "string") entry.type = c.type;
      if (typeof c.status === "string") entry.status = c.status;
      if (Object.keys(entry).length > 0) {
        conditions.push(entry);
      }
    }
    if (conditions.length > 0) {
      result.conditions = conditions;
    }
  }

  if (
    resource.resourceType === ResourceType.Pod &&
    Array.isArray(resource.raw.status.containerStatuses)
  ) {
    const containerStatuses: PublicContainerStatus[] = [];
    for (const cs of resource.raw.status.containerStatuses) {
      const entry: PublicContainerStatus = {};
      if (typeof cs.name === "string") entry.name = cs.name;
      if (typeof cs.ready === "boolean") entry.ready = cs.ready;
      if (typeof cs.image === "string") entry.image = cs.image;
      if (typeof cs.restartCount === "number") {
        entry.restartCount = cs.restartCount;
      }
      if (Object.keys(entry).length > 0) {
        containerStatuses.push(entry);
      }
    }
    if (containerStatuses.length > 0) {
      result.containerStatuses = containerStatuses;
    }
  }

  return Object.keys(result).length > 0 ? result : undefined;
};

const buildPublicSpec = (
  resource: ResourceData,
): PublicResourceSpec | undefined => {
  if (resource.resourceType === ResourceType.Service) {
    const rawPorts = resource.raw.spec?.ports;
    if (!Array.isArray(rawPorts) || rawPorts.length === 0) return undefined;

    const ports: PublicServicePort[] = [];
    for (const p of rawPorts) {
      const entry: PublicServicePort = {};
      if (typeof p.name === "string") entry.name = p.name;
      if (typeof p.port === "number") entry.port = p.port;
      if (
        typeof p.targetPort === "string" ||
        typeof p.targetPort === "number"
      ) {
        entry.targetPort = p.targetPort;
      }
      if (typeof p.protocol === "string") entry.protocol = p.protocol;
      if (Object.keys(entry).length > 0) {
        ports.push(entry);
      }
    }

    return ports.length > 0 ? { ports } : undefined;
  }

  if (resource.resourceType === ResourceType.Deployment) {
    const rawSpec = resource.raw.spec;
    if (!rawSpec) return undefined;

    const spec: PublicResourceSpec = {};
    if (typeof rawSpec.replicas === "number") {
      spec.replicas = rawSpec.replicas;
    }
    if (typeof rawSpec.strategy?.type === "string") {
      spec.strategy = { type: rawSpec.strategy.type };
    }

    return Object.keys(spec).length > 0 ? spec : undefined;
  }

  if (resource.resourceType === ResourceType.CronJob) {
    const schedule = resource.raw.spec?.schedule;
    return typeof schedule === "string" ? { schedule } : undefined;
  }

  if (resource.resourceType === ResourceType.HorizontalPodAutoscaler) {
    const rawSpec = resource.raw.spec;
    if (!rawSpec) return undefined;

    const spec: PublicResourceSpec = {};
    if (typeof rawSpec.minReplicas === "number") {
      spec.minReplicas = rawSpec.minReplicas;
    }
    if (typeof rawSpec.maxReplicas === "number") {
      spec.maxReplicas = rawSpec.maxReplicas;
    }
    if (rawSpec.scaleTargetRef) {
      const targetRef: { kind?: string; name?: string } = {};
      if (typeof rawSpec.scaleTargetRef.kind === "string") {
        targetRef.kind = rawSpec.scaleTargetRef.kind;
      }
      if (typeof rawSpec.scaleTargetRef.name === "string") {
        targetRef.name = rawSpec.scaleTargetRef.name;
      }
      if (Object.keys(targetRef).length > 0) {
        spec.scaleTargetRef = targetRef;
      }
    }

    return Object.keys(spec).length > 0 ? spec : undefined;
  }

  return undefined;
};

export const toPublicResourceDetail = (
  resource: ResourceData,
): PublicResourceDetail => {
  const raw: PublicKubernetesResource = {};

  const metadata = buildPublicMetadata(resource.raw.metadata);
  if (metadata) raw.metadata = metadata;

  const spec = buildPublicSpec(resource);
  if (spec) raw.spec = spec;

  const status = buildPublicStatus(resource);
  if (status) raw.status = status;

  if (
    resource.resourceType === ResourceType.ConfigMap &&
    resource.raw.data &&
    Object.keys(resource.raw.data).length > 0
  ) {
    raw.data = { ...resource.raw.data };
  }

  return {
    resourceType: resource.resourceType,
    raw,
  };
};
