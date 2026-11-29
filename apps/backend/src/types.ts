import * as k8s from "@kubernetes/client-node";

export enum ResourceType {
  Pod = "Pod",
  Namespace = "Namespace",
  Node = "Node",
  Ingress = "Ingress",
  PersistentVolumeClaim = "PersistentVolumeClaim",
  PersistentVolume = "PersistentVolume",
  Deployment = "Deployment",
  ReplicaSet = "ReplicaSet",
  Service = "Service",
  ConfigMap = "ConfigMap",
  Secret = "Secret",
  ServiceAccount = "ServiceAccount",
  EndpointSlice = "EndpointSlice",
  DaemonSet = "DaemonSet",
  StatefulSet = "StatefulSet",
  CronJob = "CronJob",
  Job = "Job",
  HorizontalPodAutoscaler = "HorizontalPodAutoscaler",
}

export enum ResourceEventType {
  ADDED = "ADDED",
  MODIFIED = "MODIFIED",
  DELETED = "DELETED",
}

export type Resources =
  | k8s.V1Pod
  | k8s.V1Namespace
  | k8s.V1Node
  | k8s.V1Ingress
  | k8s.V1PersistentVolumeClaim
  | k8s.V1PersistentVolume
  | k8s.V1Deployment
  | k8s.V1ReplicaSet
  | k8s.V1Service
  | k8s.V1ConfigMap
  | k8s.V1Secret
  | k8s.V1ServiceAccount
  | k8s.V1EndpointSlice
  | k8s.V1DaemonSet
  | k8s.V1StatefulSet
  | k8s.V1CronJob
  | k8s.V1Job
  | k8s.V2HorizontalPodAutoscaler;

export type ResourceData =
  | {
      resourceType: ResourceType.Pod;
      raw: k8s.V1Pod;
    }
  | {
      resourceType: ResourceType.Namespace;
      raw: k8s.V1Namespace;
    }
  | {
      resourceType: ResourceType.Node;
      raw: k8s.V1Node;
    }
  | {
      resourceType: ResourceType.Ingress;
      raw: k8s.V1Ingress;
    }
  | {
      resourceType: ResourceType.PersistentVolumeClaim;
      raw: k8s.V1PersistentVolumeClaim;
    }
  | {
      resourceType: ResourceType.PersistentVolume;
      raw: k8s.V1PersistentVolume;
    }
  | {
      resourceType: ResourceType.Deployment;
      raw: k8s.V1Deployment;
    }
  | {
      resourceType: ResourceType.ReplicaSet;
      raw: k8s.V1ReplicaSet;
    }
  | {
      resourceType: ResourceType.Service;
      raw: k8s.V1Service;
    }
  | {
      resourceType: ResourceType.ConfigMap;
      raw: k8s.V1ConfigMap;
    }
  | {
      resourceType: ResourceType.Secret;
      raw: k8s.V1Secret;
    }
  | {
      resourceType: ResourceType.ServiceAccount;
      raw: k8s.V1ServiceAccount;
    }
  | {
      resourceType: ResourceType.EndpointSlice;
      raw: k8s.V1EndpointSlice;
    }
  | {
      resourceType: ResourceType.DaemonSet;
      raw: k8s.V1DaemonSet;
    }
  | {
      resourceType: ResourceType.StatefulSet;
      raw: k8s.V1StatefulSet;
    }
  | {
      resourceType: ResourceType.CronJob;
      raw: k8s.V1CronJob;
    }
  | {
      resourceType: ResourceType.Job;
      raw: k8s.V1Job;
    }
  | {
      resourceType: ResourceType.HorizontalPodAutoscaler;
      raw: k8s.V2HorizontalPodAutoscaler;
    };

export interface Edge {
  source: string;
  target: string;
  type: string;
}

export type NodeHealth = "healthy" | "warning" | "error" | "unknown";

export interface NodeMetadata {
  id: string;
  name: string;
  namespace: string | undefined;
  resourceType: ResourceType;
  health: NodeHealth;
  scaledToZero?: boolean;
}

export interface Delta {
  addedNodes: NodeMetadata[];
  modifiedNodes: NodeMetadata[];

  removedNodes: string[];

  addedEdges: Edge[];
  removedEdges: Edge[];
  isSnapshot?: boolean;
}

export interface PublicResourceMetadata {
  name?: string;
  namespace?: string;
  creationTimestamp?: string;
  uid?: string;
  labels?: Record<string, string>;
}

export interface PublicCondition {
  type?: string;
  status?: string;
}

export interface PublicContainerStatus {
  name?: string;
  ready?: boolean;
  image?: string;
  restartCount?: number;
}

export interface PublicResourceStatus {
  phase?: string;
  availableReplicas?: number;
  fullyLabeledReplicas?: number;
  observedGeneration?: number;
  readyReplicas?: number;
  replicas?: number;
  active?: number;
  succeeded?: number;
  failed?: number;
  currentReplicas?: number;
  desiredReplicas?: number;
  conditions?: PublicCondition[];
  containerStatuses?: PublicContainerStatus[];
}

export interface PublicServicePort {
  name?: string;
  port?: number;
  targetPort?: string | number;
  protocol?: string;
}

export interface PublicResourceSpec {
  ports?: PublicServicePort[];
  replicas?: number;
  strategy?: {
    type?: string;
  };
  schedule?: string;
  minReplicas?: number;
  maxReplicas?: number;
  scaleTargetRef?: {
    kind?: string;
    name?: string;
  };
}

export interface PublicKubernetesResource {
  metadata?: PublicResourceMetadata;
  spec?: PublicResourceSpec;
  status?: PublicResourceStatus;
  data?: Record<string, string>;
}

export interface PublicResourceDetail {
  resourceType: ResourceType;
  raw: PublicKubernetesResource;
}
