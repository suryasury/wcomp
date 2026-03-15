import { useState, useCallback } from "react";

const API_BASE = "/api";

async function apiFetch(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  const headers = {
    "Content-Type": "application/json",
    ...options.headers,
  };

  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "Request failed" }));
    throw new Error(error.error || `HTTP ${response.status}`);
  }

  return response.json();
}

export function useApi() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const request = useCallback(async (endpoint, options = {}) => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch(endpoint, options);
      return data;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const get = useCallback(
    (endpoint) => request(endpoint),
    [request]
  );

  const post = useCallback(
    (endpoint, body) =>
      request(endpoint, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    [request]
  );

  const put = useCallback(
    (endpoint, body) =>
      request(endpoint, {
        method: "PUT",
        body: JSON.stringify(body),
      }),
    [request]
  );

  const del = useCallback(
    (endpoint) =>
      request(endpoint, { method: "DELETE" }),
    [request]
  );

  return { get, post, put, del, loading, error };
}

export { apiFetch };
