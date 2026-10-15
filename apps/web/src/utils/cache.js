import { useQuery, QueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

function getToken() {
  if (typeof window === 'undefined') return '';
  return sessionStorage.getItem('dental_token') || '';
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 30 * 60 * 1000,
      refetchOnWindowFocus: true,
      retry: 1,
    },
  },
});

const syncChannel = typeof window !== 'undefined' && 'BroadcastChannel' in window
  ? new BroadcastChannel('dental_app_sync')
  : null;

if (syncChannel) {
  syncChannel.onmessage = (event) => {
    if (event.data && event.data.type === 'invalidate') {
      const { url, exact } = event.data;
      if (url) {
        if (exact) {
          queryClient.invalidateQueries({
            predicate: (query) =>
              Array.isArray(query.queryKey) && query.queryKey[0] === url,
          });
        } else {
          queryClient.invalidateQueries({
            predicate: (query) =>
              Array.isArray(query.queryKey) &&
              typeof query.queryKey[0] === 'string' &&
              query.queryKey[0].startsWith(url),
          });
        }
      } else {
        queryClient.invalidateQueries();
      }
    } else if (event.data && event.data.type === 'clear_cache') {
      queryClient.clear();
    }
  };
}

async function fetchJson(url, options = {}) {
  const token = getToken();
  let lang = "en";
  if (typeof window !== "undefined") {
    try {
      lang = localStorage.getItem("dental_language") || "en";
    } catch {}
  }
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: "Bearer " + token,
      "Accept-Language": lang,
      "X-Language": lang,
      ...options.headers,
    },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed fetch");
  return data;
}

export function useCachedFetch(url, options = {}) {
  const token = getToken();
  const stableOptions = useMemo(() => options, [JSON.stringify(options)]);
  
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: [url, token, stableOptions],
    queryFn: () => fetchJson(url, stableOptions),
    enabled: Boolean(url),
  });

  const mutate = useCallback(async (overrideData) => {
    if (overrideData !== undefined) {
      queryClient.setQueryData([url, token, stableOptions], overrideData);
      return;
    }
    await refetch();
  }, [url, token, stableOptions, refetch]);

  return { 
    data: data || null, 
    error: error ? error.message : null, 
    isLoading, 
    mutate 
  };
}

export function invalidateCache(url, exact = false) {
  if (url) {
    if (exact) {
      queryClient.invalidateQueries({
        predicate: (query) =>
          Array.isArray(query.queryKey) && query.queryKey[0] === url,
      });
    } else {
      queryClient.invalidateQueries({
        predicate: (query) =>
          Array.isArray(query.queryKey) &&
          typeof query.queryKey[0] === 'string' &&
          query.queryKey[0].startsWith(url),
      });
    }
  } else {
    queryClient.invalidateQueries();
  }

  try {
    syncChannel?.postMessage({ type: 'invalidate', url, exact });
  } catch (e) {
    // ignore
  }
}
export const cacheDelete = invalidateCache;

export async function cachedFetch(url, ttlMs, options = {}) {
  const token = getToken();
  return queryClient.fetchQuery({
    queryKey: [url, token, options],
    queryFn: () => fetchJson(url, options),
    staleTime: ttlMs !== undefined ? ttlMs : 5 * 60 * 1000,
  });
}

export function prefetchCached(url, ttlMs, options = {}) {
  const token = getToken();
  return queryClient.prefetchQuery({
    queryKey: [url, token, options],
    queryFn: () => fetchJson(url, options),
    staleTime: ttlMs !== undefined ? ttlMs : 5 * 60 * 1000,
  });
}

export function clearCache() {
  queryClient.clear();
  try {
    syncChannel?.postMessage({ type: 'clear_cache' });
  } catch (e) {}
}
