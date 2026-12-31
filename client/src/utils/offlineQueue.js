/**
 * PerkBite Offline POS Queue & Network Resilience Engine
 * Provides persistent local queueing for cashier operations during intermittent internet drops.
 */

const STORAGE_KEY = 'perkbyte_offline_pos_queue';
let flushInFlight = false;

function quarantineCorruptedQueue(raw) {
  try {
    const backupKey = `${STORAGE_KEY}_corrupted_${Date.now()}`;
    localStorage.setItem(backupKey, raw);
    console.warn(`Quarantined unparseable offline queue under ${backupKey}`);
  } catch (err) {
    console.error('Failed to quarantine corrupted offline queue:', err);
  }
}

export function getOfflineQueue() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
    quarantineCorruptedQueue(raw);
    return [];
  } catch (err) {
    console.error('Failed to parse offline queue:', err);
    if (typeof raw === 'string' && raw.length > 0) {
      quarantineCorruptedQueue(raw);
    }
    return [];
  }
}

export function saveOfflineQueue(queue) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
    if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('pos:queue_updated', { detail: { queue, count: queue.length } }));
    }
  } catch (err) {
    console.error('Failed to persist offline queue:', err);
  }
}

function generateQueueId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `off_${crypto.randomUUID()}`;
  }
  return `off_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
}

export function enqueueOfflineOperation({ type, endpoint, url, method = 'POST', body, optimisticOrder, idempotencyKey }) {
  const queue = getOfflineQueue();
  const targetEndpoint = endpoint || url;
  const resolvedId = idempotencyKey || generateQueueId();
  const queueItem = {
    id: resolvedId,
    type,
    endpoint: targetEndpoint,
    method,
    body,
    optimisticOrder,
    createdAt: new Date().toISOString(),
  };

  queue.push(queueItem);
  saveOfflineQueue(queue);
  return queueItem;
}

export function removeQueueItem(id) {
  const queue = getOfflineQueue().filter(item => item.id !== id);
  saveOfflineQueue(queue);
}

export function clearOfflineQueue() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('pos:queue_updated', { detail: { queue: [], count: 0 } }));
    }
  } catch {}
}

/**
 * Flush and replay all queued operations sequentially.
 * Guards against concurrent flushes and preserves backward compatibility with legacy `url` entries.
 */
export async function flushOfflineQueue(apiFn) {
  if (typeof apiFn !== 'function') {
    throw new TypeError('flushOfflineQueue requires an apiFn callback.');
  }
  if (flushInFlight) {
    return { processed: 0, failed: 0, results: [], skipped: true };
  }

  const queue = getOfflineQueue();
  if (!queue.length) return { processed: 0, failed: 0, results: [] };

  flushInFlight = true;
  const results = [];
  const remaining = [];
  let processed = 0;
  let failed = 0;

  try {
    for (const item of queue) {
      const targetEndpoint = item.endpoint || item.url;
      if (!targetEndpoint) {
        failed++;
        results.push({ item, success: false, error: 'Missing endpoint for queued operation' });
        remaining.push(item);
        continue;
      }
      try {
        const res = await apiFn(targetEndpoint, {
          method: item.method || 'POST',
          headers: { 'X-Idempotency-Key': item.id },
          body: JSON.stringify(item.body),
        });
        processed++;
        results.push({ item, success: true, res });
      } catch (err) {
        console.error(`Failed to replay offline operation ${item.id}:`, err);
        failed++;
        results.push({ item, success: false, error: err.message });
        remaining.push(item);
      }
    }

    saveOfflineQueue(remaining);
    if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('pos:queue_synced', { detail: { processed, failed, results } }));
    }
    return { processed, failed, results };
  } finally {
    flushInFlight = false;
  }
}
