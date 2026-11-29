import { useEffect, useRef, useState } from "react";
import type { ResourceData } from "../types/resources";

export const useResourceDetail = (
  resourceId: string | null,
  refreshKey = 0,
) => {
  const [resource, setResource] = useState<ResourceData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const prevResourceIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!resourceId) {
      prevResourceIdRef.current = null;
      setResource(null);
      setLoading(false);
      setError(null);
      return;
    }

    const isNewResource = prevResourceIdRef.current !== resourceId;
    prevResourceIdRef.current = resourceId;

    const controller = new AbortController();

    const fetchResource = async () => {
      if (isNewResource) {
        setLoading(true);
      }
      setError(null);

      try {
        const apiUrl = import.meta.env.VITE_API_URL || "";
        const response = await fetch(
          `${apiUrl}/api/resource/${encodeURIComponent(resourceId)}`,
          { signal: controller.signal },
        );

        if (!response.ok) {
          throw new Error(`Failed to fetch resource: ${response.statusText}`);
        }

        const data = await response.json();
        setResource(data);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
        setError(
          err instanceof Error ? err : new Error("Unknown error occurred"),
        );
        setResource(null);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void fetchResource();

    return () => {
      controller.abort();
    };
  }, [resourceId, refreshKey]);

  return { resource, loading, error };
};
