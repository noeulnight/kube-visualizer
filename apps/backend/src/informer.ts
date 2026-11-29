import * as k8s from "@kubernetes/client-node";
import { EventEmitter } from "events";
import {
  ResourceEventType,
  ResourceType,
  type ResourceData,
  type Resources,
} from "./types";
import { maskSensitiveData } from "./sanitize";

const kc = new k8s.KubeConfig();

if (process.env.KUBECONFIG) {
  kc.loadFromFile(process.env.KUBECONFIG);
} else if (
  process.env.KUBERNETES_SERVICE_HOST &&
  process.env.KUBERNETES_SERVICE_PORT
) {
  kc.loadFromCluster();
} else {
  kc.loadFromDefault();
}

const coreApi = kc.makeApiClient(k8s.CoreV1Api);
const appsApi = kc.makeApiClient(k8s.AppsV1Api);
const batchApi = kc.makeApiClient(k8s.BatchV1Api);
const autoscalingApi = kc.makeApiClient(k8s.AutoscalingV2Api);
const networkingApi = kc.makeApiClient(k8s.NetworkingV1Api);
const discoveryApi = kc.makeApiClient(k8s.DiscoveryV1Api);

export const k8sEvents = new EventEmitter();
const logK8sEvents = process.env.LOG_K8S_EVENTS === "true";
const watchSecrets = process.env.WATCH_SECRETS !== "false";

const resourceCache: Map<string, ResourceData> = new Map();
const getResourceKey = (type: ResourceType, obj: Resources) =>
  `${type}:${obj.metadata?.namespace ?? ""}/${obj.metadata?.name}`;

const emitAndCache = (
  eventType: ResourceEventType,
  resource: ResourceData,
) => {
  const { raw, resourceType } = resource;
  const key = getResourceKey(resourceType, raw);
  let sanitized: ResourceData;

  if (eventType === ResourceEventType.DELETED) {
    resourceCache.delete(key);
    sanitized = maskSensitiveData(resource);
  } else {
    const cached = resourceCache.get(key);
    if (
      cached?.raw.metadata?.resourceVersion === raw.metadata?.resourceVersion
    ) {
      return;
    }
    sanitized = maskSensitiveData(resource);
    resourceCache.set(key, sanitized);
  }

  if (logK8sEvents) {
    console.log(
      `[K8S-EVENT] ${eventType} ${resourceType} ${sanitized.raw.metadata?.namespace ?? ""}/${sanitized.raw.metadata?.name}`,
    );
  }

  k8sEvents.emit("event", {
    type: eventType,
    resourceType,
    name: sanitized.raw.metadata?.name,
    namespace: sanitized.raw.metadata?.namespace ?? "",
    raw: sanitized.raw,
  });
};

export const podInformer = k8s.makeInformer(kc, "/api/v1/pods", () =>
  coreApi.listPodForAllNamespaces(),
);

export const deploymentInformer = k8s.makeInformer(
  kc,
  "/apis/apps/v1/deployments",
  () => appsApi.listDeploymentForAllNamespaces(),
);

export const replicaSetInformer = k8s.makeInformer(
  kc,
  "/apis/apps/v1/replicasets",
  () => appsApi.listReplicaSetForAllNamespaces(),
);

export const namespaceInformer = k8s.makeInformer(
  kc,
  "/api/v1/namespaces",
  () => coreApi.listNamespace(),
);

export const nodeInformer = k8s.makeInformer(kc, "/api/v1/nodes", () =>
  coreApi.listNode(),
);

export const serviceInformer = k8s.makeInformer(kc, "/api/v1/services", () =>
  coreApi.listServiceForAllNamespaces(),
);

export const ingressInformer = k8s.makeInformer(
  kc,
  "/apis/networking.k8s.io/v1/ingresses",
  () => networkingApi.listIngressForAllNamespaces(),
);

export const daemonSetInformer = k8s.makeInformer(
  kc,
  "/apis/apps/v1/daemonsets",
  () => appsApi.listDaemonSetForAllNamespaces(),
);

export const statefulSetInformer = k8s.makeInformer(
  kc,
  "/apis/apps/v1/statefulsets",
  () => appsApi.listStatefulSetForAllNamespaces(),
);

export const configMapInformer = k8s.makeInformer(
  kc,
  "/api/v1/configmaps",
  () => coreApi.listConfigMapForAllNamespaces(),
);

export const secretInformer = k8s.makeInformer(kc, "/api/v1/secrets", () =>
  coreApi.listSecretForAllNamespaces(),
);

export const serviceAccountInformer = k8s.makeInformer(
  kc,
  "/api/v1/serviceaccounts",
  () => coreApi.listServiceAccountForAllNamespaces(),
);

export const endpointSliceInformer = k8s.makeInformer(
  kc,
  "/apis/discovery.k8s.io/v1/endpointslices",
  () => discoveryApi.listEndpointSliceForAllNamespaces(),
);

export const persistentVolumeInformer = k8s.makeInformer(
  kc,
  "/api/v1/persistentvolumes",
  () => coreApi.listPersistentVolume(),
);

export const persistentVolumeClaimInformer = k8s.makeInformer(
  kc,
  "/api/v1/persistentvolumeclaims",
  () => coreApi.listPersistentVolumeClaimForAllNamespaces(),
);

export const cronJobInformer = k8s.makeInformer(
  kc,
  "/apis/batch/v1/cronjobs",
  () => batchApi.listCronJobForAllNamespaces(),
);

export const jobInformer = k8s.makeInformer(kc, "/apis/batch/v1/jobs", () =>
  batchApi.listJobForAllNamespaces(),
);

export const hpaInformer = k8s.makeInformer(
  kc,
  "/apis/autoscaling/v2/horizontalpodautoscalers",
  () => autoscalingApi.listHorizontalPodAutoscalerForAllNamespaces(),
);

interface TrackedInformer {
  informer: k8s.Informer<Resources>;
  type: ResourceType;
  retryCount: number;
  retryTimer: NodeJS.Timeout | null;
  ready: boolean;
  started: boolean;
  startErrorSeen: boolean;
}

const trackedInformers: TrackedInformer[] = [];

const scheduleRestart = (entry: TrackedInformer) => {
  if (!entry.started || entry.retryTimer) return;

  entry.ready = false;
  const delay = Math.min(1000 * 2 ** entry.retryCount, 30000);
  entry.retryCount += 1;

  entry.retryTimer = setTimeout(() => {
    entry.retryTimer = null;
    void startTrackedInformer(entry);
  }, delay);
};

const startTrackedInformer = async (entry: TrackedInformer): Promise<void> => {
  entry.startErrorSeen = false;
  try {
    await entry.informer.start();
    if (!entry.startErrorSeen) {
      entry.ready = true;
      entry.retryCount = 0;
    }
  } catch (err) {
    console.error(`Failed to start ${entry.type} informer:`, err);
    scheduleRestart(entry);
  }
};

const setupInformer = (
  informer: k8s.Informer<Resources>,
  type: ResourceType,
) => {
  const entry: TrackedInformer = {
    informer,
    type,
    retryCount: 0,
    retryTimer: null,
    ready: false,
    started: false,
    startErrorSeen: false,
  };
  trackedInformers.push(entry);

  informer.on("add", (obj) => {
    entry.ready = true;
    entry.retryCount = 0;
    emitAndCache(ResourceEventType.ADDED, {
      resourceType: type,
      raw: obj,
    } as ResourceData);
  });
  informer.on("update", (obj) =>
    emitAndCache(ResourceEventType.MODIFIED, {
      resourceType: type,
      raw: obj,
    } as ResourceData),
  );
  informer.on("delete", (obj) =>
    emitAndCache(ResourceEventType.DELETED, {
      resourceType: type,
      raw: obj,
    } as ResourceData),
  );
  informer.on("error", (err) => {
    entry.startErrorSeen = true;
    console.error(`${type} Informer error:`, err);
    scheduleRestart(entry);
  });
};

setupInformer(podInformer, ResourceType.Pod);
setupInformer(deploymentInformer, ResourceType.Deployment);
setupInformer(replicaSetInformer, ResourceType.ReplicaSet);
setupInformer(namespaceInformer, ResourceType.Namespace);
setupInformer(nodeInformer, ResourceType.Node);
setupInformer(serviceInformer, ResourceType.Service);
setupInformer(ingressInformer, ResourceType.Ingress);
setupInformer(daemonSetInformer, ResourceType.DaemonSet);
setupInformer(statefulSetInformer, ResourceType.StatefulSet);
setupInformer(configMapInformer, ResourceType.ConfigMap);
if (watchSecrets) {
  setupInformer(secretInformer, ResourceType.Secret);
}
setupInformer(serviceAccountInformer, ResourceType.ServiceAccount);
setupInformer(endpointSliceInformer, ResourceType.EndpointSlice);
setupInformer(persistentVolumeInformer, ResourceType.PersistentVolume);
setupInformer(
  persistentVolumeClaimInformer,
  ResourceType.PersistentVolumeClaim,
);
setupInformer(cronJobInformer, ResourceType.CronJob);
setupInformer(jobInformer, ResourceType.Job);
setupInformer(hpaInformer, ResourceType.HorizontalPodAutoscaler);

export const getCurrentState = () => {
  return Array.from(resourceCache.values());
};

export const getResourceById = (id: string): ResourceData | undefined => {
  return resourceCache.get(id);
};

export const getInformerStatus = () => {
  const totalInformers = trackedInformers.length;
  const readyInformers = trackedInformers.filter((entry) => entry.ready).length;
  return {
    readyInformers,
    totalInformers,
    resourceCount: resourceCache.size,
  };
};

export const startInformers = () => {
  trackedInformers.forEach((entry) => {
    entry.started = true;
    void startTrackedInformer(entry);
  });
};
