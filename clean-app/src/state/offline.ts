export interface OfflineProgress {
  done: number;
  total: number;
}

export interface OfflineResult {
  done: number;
  failed: number;
  total: number;
}

async function getActiveWorker(): Promise<ServiceWorker | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return registration?.active ?? null;
}

export function keepFirstVisitForOffline(): void {
  new PerformanceObserver((list) => {
    const urls = list.getEntries().map((entry) => entry.name).filter((url) => url.startsWith(`${location.origin}/`));
    void navigator.serviceWorker.ready.then(({ active }) => active?.postMessage({ type: 'cache-visited', urls }));
  }).observe({ type: 'resource', buffered: true });
}

export async function getOfflineStatus(): Promise<{ cached: number; total: number } | null> {
  const worker = await getActiveWorker();
  if (!worker) return null;
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = window.setTimeout(() => resolve(null), 5000);
    channel.port1.onmessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; cached?: number; total?: number };
      if (data?.type === 'status' && typeof data.cached === 'number' && typeof data.total === 'number') {
        window.clearTimeout(timer);
        resolve({ cached: data.cached, total: data.total });
      }
    };
    worker.postMessage({ type: 'cache-status' }, [channel.port2]);
  });
}

export async function cacheAllForOffline(
  onProgress: (progress: OfflineProgress) => void
): Promise<OfflineResult> {
  const worker = await getActiveWorker();
  if (!worker) throw new Error('Service worker is not active.');
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; done?: number; failed?: number; total?: number };
      if (data?.type === 'progress' && typeof data.done === 'number' && typeof data.total === 'number') {
        onProgress({ done: data.done, total: data.total });
      }
      if (data?.type === 'complete') {
        resolve({ done: data.done ?? 0, failed: data.failed ?? 0, total: data.total ?? 0 });
      }
    };
    worker.postMessage({ type: 'cache-all' }, [channel.port2]);
  });
}
