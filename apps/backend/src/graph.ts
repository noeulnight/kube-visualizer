import * as k8s from "@kubernetes/client-node";
import {
  Delta,
  Edge,
  NodeHealth,
  NodeMetadata,
  ResourceData,
  ResourceType,
} from "./types";

const POD_ERROR_REASONS = new Set([
  "CrashLoopBackOff",
  "ImagePullBackOff",
  "ErrImagePull",
  "CreateContainerConfigError",
  "CreateContainerError",
  "RunContainerError",
  "OOMKilled",
]);

export const getNodeHealth = (res: ResourceData): NodeHealth => {
  switch (res.resourceType) {
    case ResourceType.Pod: {
      const phase = res.raw.status?.phase;
      if (phase === "Failed") return "error";
      if (phase === "Succeeded") return "healthy";
      if (phase === "Pending") return "warning";
      if (phase === "Running") {
        const statuses = res.raw.status?.containerStatuses ?? [];
        let hasNotReady = false;
        for (const cs of statuses) {
          const waitingReason = cs.state?.waiting?.reason;
          const terminatedReason = cs.state?.terminated?.reason;
          if (
            (waitingReason && POD_ERROR_REASONS.has(waitingReason)) ||
            (terminatedReason && POD_ERROR_REASONS.has(terminatedReason))
          ) {
            return "error";
          }
          if (!cs.ready) {
            hasNotReady = true;
          }
        }
        return hasNotReady ? "warning" : "healthy";
      }
      return "unknown";
    }

    case ResourceType.Deployment:
    case ResourceType.ReplicaSet:
    case ResourceType.StatefulSet: {
      const desired = res.raw.spec?.replicas ?? 0;
      const ready = res.raw.status?.readyReplicas ?? 0;
      if (desired === 0 || ready >= desired) return "healthy";
      return ready === 0 ? "error" : "warning";
    }

    case ResourceType.DaemonSet: {
      const desired = res.raw.status?.desiredNumberScheduled ?? 0;
      const numberReady = res.raw.status?.numberReady ?? 0;
      if (desired === 0 || numberReady >= desired) return "healthy";
      return numberReady === 0 ? "error" : "warning";
    }

    case ResourceType.Node: {
      const readyCond = res.raw.status?.conditions?.find(
        (c) => c.type === "Ready",
      );
      if (readyCond?.status === "True") return "healthy";
      if (readyCond?.status === "False") return "error";
      return "warning";
    }

    case ResourceType.PersistentVolume:
    case ResourceType.PersistentVolumeClaim: {
      const phase = res.raw.status?.phase;
      if (phase === "Bound") return "healthy";
      if (phase === "Pending") return "warning";
      if (phase === "Failed") return "error";
      return "unknown";
    }

    case ResourceType.Namespace: {
      const phase = res.raw.status?.phase;
      if (phase === "Active") return "healthy";
      if (phase === "Terminating") return "warning";
      return "unknown";
    }

    case ResourceType.Job: {
      const active = res.raw.status?.active ?? 0;
      const succeeded = res.raw.status?.succeeded ?? 0;
      const failed = res.raw.status?.failed ?? 0;
      if (failed > 0 && succeeded === 0) return "error";
      if (active > 0) return "warning";
      if (succeeded > 0) return "healthy";
      return "unknown";
    }

    case ResourceType.CronJob:
      return res.raw.spec?.suspend ? "warning" : "healthy";

    case ResourceType.HorizontalPodAutoscaler: {
      const conditions = res.raw.status?.conditions ?? [];
      const ableToScale = conditions.find((c) => c.type === "AbleToScale");
      if (ableToScale?.status === "False") return "error";
      const scalingLimited = conditions.find(
        (c) => c.type === "ScalingLimited",
      );
      if (scalingLimited?.status === "True") return "warning";
      return "healthy";
    }

    default:
      return "unknown";
  }
};

const toMetadataNode = (res: ResourceData): NodeMetadata => {
  const scaledToZero =
    res.resourceType === ResourceType.ReplicaSet &&
    (res.raw.spec?.replicas ?? 0) === 0 &&
    (res.raw.status?.replicas ?? 0) === 0;

  return {
    id: getResourceId(res),
    name: res.raw.metadata?.name || "",
    namespace: res.raw.metadata?.namespace ?? "",
    resourceType: res.resourceType,
    health: getNodeHealth(res),
    ...(scaledToZero ? { scaledToZero: true } : {}),
  };
};

const getResourceId = (res: ResourceData): string => {
  return `${res.resourceType}:${res.raw.metadata?.namespace ?? ""}/${res.raw.metadata?.name}`;
};

const edgeKey = (edge: Edge): string => {
  return `${edge.source}|${edge.target}|${edge.type}`;
};

const addPodConfigEdges = (
  pod: k8s.V1Pod,
  id: string,
  namespace: string,
  addEdge: (edge: Edge) => void,
) => {
  pod.spec?.imagePullSecrets?.forEach((secret) => {
    if (secret.name) {
      addEdge({
        source: id,
        target: `Secret:${namespace}/${secret.name}`,
        type: "uses-secret",
      });
    }
  });

  const serviceAccountName =
    pod.spec?.serviceAccountName || pod.spec?.serviceAccount;
  if (serviceAccountName) {
    addEdge({
      source: id,
      target: `ServiceAccount:${namespace}/${serviceAccountName}`,
      type: "uses-sa",
    });
  }

  pod.spec?.volumes?.forEach((volume) => {
    if (volume.secret?.secretName) {
      addEdge({
        source: id,
        target: `Secret:${namespace}/${volume.secret.secretName}`,
        type: "uses-secret",
      });
    }

    if (volume.configMap?.name) {
      addEdge({
        source: id,
        target: `ConfigMap:${namespace}/${volume.configMap.name}`,
        type: "uses-config",
      });
    }

    if (volume.persistentVolumeClaim?.claimName) {
      addEdge({
        source: id,
        target: `PersistentVolumeClaim:${namespace}/${volume.persistentVolumeClaim.claimName}`,
        type: "uses-pvc",
      });
    }
  });

  const allContainers = [
    ...(pod.spec?.containers ?? []),
    ...(pod.spec?.initContainers ?? []),
    ...(pod.spec?.ephemeralContainers ?? []),
  ];

  allContainers.forEach((container) => {
    container.envFrom?.forEach((envFrom) => {
      if (envFrom.configMapRef?.name) {
        addEdge({
          source: id,
          target: `ConfigMap:${namespace}/${envFrom.configMapRef.name}`,
          type: "uses-config",
        });
      }

      if (envFrom.secretRef?.name) {
        addEdge({
          source: id,
          target: `Secret:${namespace}/${envFrom.secretRef.name}`,
          type: "uses-secret",
        });
      }
    });

    container.env?.forEach((env) => {
      const configMapName = env.valueFrom?.configMapKeyRef?.name;
      if (configMapName) {
        addEdge({
          source: id,
          target: `ConfigMap:${namespace}/${configMapName}`,
          type: "uses-config",
        });
      }

      const secretName = env.valueFrom?.secretKeyRef?.name;
      if (secretName) {
        addEdge({
          source: id,
          target: `Secret:${namespace}/${secretName}`,
          type: "uses-secret",
        });
      }
    });
  });
};

export const getEdges = (resources: ResourceData[]) => {
  const edges: Edge[] = [];
  const seenEdges = new Set<string>();
  const resourceIds = new Set(resources.map(getResourceId));
  const addEdge = (edge: Edge) => {
    if (!resourceIds.has(edge.source) || !resourceIds.has(edge.target)) {
      return;
    }
    const key = edgeKey(edge);
    if (!seenEdges.has(key)) {
      seenEdges.add(key);
      edges.push(edge);
    }
  };

  resources.forEach((res) => {
    const resourceType = res.resourceType;
    const raw = res.raw;
    const name = raw.metadata?.name;
    const namespace = raw.metadata?.namespace ?? "";
    const id = `${resourceType}:${namespace}/${name}`;

    // 0. Namespace -> Top-level Resources
    if (
      namespace &&
      resourceType !== ResourceType.Namespace &&
      resourceType !== ResourceType.Node
    ) {
      const hasGraphOwner = raw.metadata?.ownerReferences?.some((owner) =>
        resourceIds.has(`${owner.kind}:${namespace}/${owner.name}`),
      );
      if (!hasGraphOwner) {
        addEdge({
          source: `Namespace:/${namespace}`,
          target: id,
          type: "contains",
        });
      }
    }

    // 1. Owner References (Deploy -> RS -> Pod, etc.)
    if (raw.metadata?.ownerReferences) {
      raw.metadata.ownerReferences.forEach((owner) => {
        const ownerId = `${owner.kind}:${namespace}/${owner.name}`;
        addEdge({
          source: ownerId,
          target: id,
          type: "owner",
        });
      });
    }

    // 2. Ingress -> Service & Ingress -> Secret (TLS)
    if (resourceType === ResourceType.Ingress) {
      const defaultSvc = res.raw.spec?.defaultBackend?.service?.name;
      if (defaultSvc) {
        addEdge({
          source: id,
          target: `Service:${namespace}/${defaultSvc}`,
          type: "routes-to",
        });
      }

      res.raw.spec?.rules?.forEach((rule) => {
        rule.http?.paths?.forEach((path) => {
          const svcName = path.backend?.service?.name;
          if (svcName) {
            addEdge({
              source: id,
              target: `Service:${namespace}/${svcName}`,
              type: "routes-to",
            });
          }
        });
      });

      res.raw.spec?.tls?.forEach((tls) => {
        if (tls.secretName) {
          addEdge({
            source: id,
            target: `Secret:${namespace}/${tls.secretName}`,
            type: "uses-secret",
          });
        }
      });
    }

    // 3. Node -> Pod & Pod config/storage/identity edges
    if (resourceType === ResourceType.Pod) {
      const pod = res.raw as k8s.V1Pod;
      if (pod.spec?.nodeName) {
        addEdge({
          source: `Node:/${pod.spec.nodeName}`,
          target: id,
          type: "hosted-on",
        });
      }

      addPodConfigEdges(pod, id, namespace, addEdge);
    }

    // 4. Service -> EndpointSlice -> Pod
    if (resourceType === ResourceType.EndpointSlice) {
      const endpointSlice = res.raw as k8s.V1EndpointSlice;
      const serviceName =
        endpointSlice.metadata?.labels?.["kubernetes.io/service-name"];
      if (serviceName) {
        addEdge({
          source: `Service:${namespace}/${serviceName}`,
          target: id,
          type: "has-endpoints",
        });
      }

      endpointSlice.endpoints?.forEach((ep) => {
        const ref = ep.targetRef;
        if (ref?.kind === "Pod" && ref.name) {
          addEdge({
            source: id,
            target: `Pod:${ref.namespace ?? namespace}/${ref.name}`,
            type: "targets",
          });
        }
      });
    }

    // 5. PVC -> PV
    if (resourceType === ResourceType.PersistentVolumeClaim) {
      const spec = res.raw.spec as k8s.V1PersistentVolumeClaimSpec | undefined;
      if (spec?.volumeName) {
        addEdge({
          source: id,
          target: `PersistentVolume:/${spec.volumeName}`,
          type: "binds-to",
        });
      }
    }

    // 6. HPA -> Target Workload
    if (resourceType === ResourceType.HorizontalPodAutoscaler) {
      const ref = res.raw.spec?.scaleTargetRef;
      if (ref?.kind && ref?.name) {
        addEdge({
          source: id,
          target: `${ref.kind}:${namespace}/${ref.name}`,
          type: "scales",
        });
      }
    }
  });

  return edges;
};

export const buildDelta = (
  previousNodes: ResourceData[],
  currentNodes: ResourceData[],
  options?: { isSnapshot?: boolean },
): Delta => {
  const prevNodeMap = new Map<string, ResourceData>();
  const currNodeMap = new Map<string, ResourceData>();

  previousNodes.forEach((node) => {
    prevNodeMap.set(getResourceId(node), node);
  });

  currentNodes.forEach((node) => {
    currNodeMap.set(getResourceId(node), node);
  });

  const addedNodes: ResourceData[] = [];
  const modifiedNodes: ResourceData[] = [];

  currentNodes.forEach((currNode) => {
    const id = getResourceId(currNode);
    const prevNode = prevNodeMap.get(id);

    if (!prevNode) {
      addedNodes.push(currNode);
    } else {
      const prevVersion = prevNode.raw.metadata?.resourceVersion;
      const currVersion = currNode.raw.metadata?.resourceVersion;

      if (prevVersion !== currVersion) {
        modifiedNodes.push(currNode);
      }
    }
  });

  const removedNodes: string[] = [];
  previousNodes.forEach((prevNode) => {
    const id = getResourceId(prevNode);
    if (!currNodeMap.has(id)) {
      removedNodes.push(id);
    }
  });

  const prevEdges = getEdges(previousNodes);
  const currEdges = getEdges(currentNodes);

  const prevEdgeSet = new Set(prevEdges.map(edgeKey));
  const currEdgeSet = new Set(currEdges.map(edgeKey));

  const addedEdges: Edge[] = currEdges.filter(
    (edge) => !prevEdgeSet.has(edgeKey(edge)),
  );

  const removedEdges: Edge[] = prevEdges.filter(
    (edge) => !currEdgeSet.has(edgeKey(edge)),
  );

  return {
    addedNodes: addedNodes.map(toMetadataNode),
    modifiedNodes: modifiedNodes.map(toMetadataNode),
    removedNodes,
    addedEdges,
    removedEdges,
    ...(options?.isSnapshot ? { isSnapshot: true } : {}),
  };
};
