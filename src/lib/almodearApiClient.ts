import { ApiOperationRecord } from '../types/almodear';
import { auth, isFirebaseConfigured } from './firebase';
import { persistApiLogToFirestore } from './firestoreStore';

const STORAGE_KEY = 'almodear_widget_operations_v1';
const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').replace(
  /\/$/,
  ''
);

const DEFAULT_SAMPLE_OPS: ApiOperationRecord[] = [
  {
    id: 'OP-1001',
    almUid: 'ALM-1',
    userName: 'Amr El-Lyon',
    operation: 'Time Availability Log',
    endpoint: '/api/almodear/time-availability',
    summary: 'Logged 8.0 available hours in Zamalek, Cairo (District)',
    timestamp: new Date(Date.now() - 1000 * 60 * 140).toISOString(),
  },
  {
    id: 'OP-1002',
    almUid: 'ALM-2',
    userName: 'Layla Mansour',
    operation: 'Client Time Log',
    endpoint: '/api/almodear/client-time',
    summary: 'Served ALM-3 for 2.5 hrs · Solar Microgrid Diagnostics',
    timestamp: new Date(Date.now() - 1000 * 60 * 95).toISOString(),
  },
  {
    id: 'OP-1003',
    almUid: 'ALM-3',
    userName: 'Omar Farooq',
    operation: 'Order Confirmation',
    endpoint: '/api/almodear/order-confirm',
    summary: 'Confirmed ITM-1002 x1 under buyer ALM-3',
    itemNumbers: ['ITM-1002'],
    timestamp: new Date(Date.now() - 1000 * 60 * 42).toISOString(),
  },
];

function isValidUid(uid: unknown): uid is string {
  return typeof uid === 'string' && /^ALM-[0-9]+$/.test(uid.trim());
}

export async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (isFirebaseConfigured && auth?.currentUser) {
    try {
      const idToken = await auth.currentUser.getIdToken();
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
    } catch {
      // Proceed without token if unavailable
    }
  }
  return headers;
}

function readLocalOps(): ApiOperationRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_SAMPLE_OPS));
      return DEFAULT_SAMPLE_OPS;
    }
    return JSON.parse(raw) as ApiOperationRecord[];
  } catch {
    return DEFAULT_SAMPLE_OPS;
  }
}

function writeLocalOps(ops: ApiOperationRecord[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ops.slice(0, 200)));
  } catch {
    // Ignore storage quota errors
  }
}

function executeBrowserPersistenceFallback(
  endpoint: string,
  body: Record<string, unknown>
): { ok: boolean; error?: string; record?: ApiOperationRecord } {
  const ops = readLocalOps();
  const pushOp = (
    op: Omit<ApiOperationRecord, 'id' | 'timestamp'>
  ): ApiOperationRecord => {
    const record: ApiOperationRecord = {
      ...op,
      id: `OP-${1000 + ops.length + 1}`,
      timestamp: new Date().toISOString(),
    };
    writeLocalOps([record, ...ops]);
    return record;
  };

  if (endpoint === '/api/almodear/time-availability') {
    const almUid = body.almUid;
    const userName = String(body.userName || almUid || '');
    const hrs = Number(body.hours ?? 0);
    if (!isValidUid(almUid)) {
      return { ok: false, error: 'Valid almUid (ALM-*) is required.' };
    }
    return {
      ok: true,
      record: pushOp({
        almUid: almUid.trim(),
        userName: userName.slice(0, 120),
        operation: 'Time Availability Log',
        endpoint,
        summary: `${body.isOnline ? 'Online' : 'Offline'} · ${hrs}h logged (${String(
          body.scope || 'district'
        )})`,
      }),
    };
  }

  if (endpoint === '/api/almodear/client-time') {
    const { providerAlmUid, providerName, clientAlmUid, durationHours, serviceTitle } = body;
    if (!isValidUid(providerAlmUid) || !isValidUid(clientAlmUid)) {
      return { ok: false, error: 'Valid provider and client UIDs (ALM-*) are required.' };
    }
    if (providerAlmUid.trim() === clientAlmUid.trim()) {
      return {
        ok: false,
        error: 'Self-service violation: A UID cannot serve its own UID.',
      };
    }
    return {
      ok: true,
      record: pushOp({
        almUid: providerAlmUid.trim(),
        userName: String(providerName || providerAlmUid).slice(0, 120),
        operation: 'Client Time Log',
        endpoint,
        summary: `Served ${clientAlmUid.trim()} for ${Number(durationHours || 1)}h · ${String(
          serviceTitle || 'Service'
        )}`,
      }),
    };
  }

  if (endpoint === '/api/almodear/p2p-payment') {
    const { senderAlmUid, senderName, recipientAlmUid, hoursAmount, itemNumbers } = body;
    if (!isValidUid(senderAlmUid) || !isValidUid(recipientAlmUid)) {
      return { ok: false, error: 'Valid sender and recipient UIDs (ALM-*) are required.' };
    }
    if (senderAlmUid.trim() === recipientAlmUid.trim()) {
      return {
        ok: false,
        error: 'Self-payment blocked: Your UID and Dealing With UID cannot match.',
      };
    }
    const items = Array.isArray(itemNumbers) ? itemNumbers.map((x) => String(x)) : undefined;
    return {
      ok: true,
      record: pushOp({
        almUid: senderAlmUid.trim(),
        userName: String(senderName || senderAlmUid).slice(0, 120),
        operation: 'Person-to-Person Payment',
        endpoint,
        summary: `Transferred ${Number(hoursAmount || 1)}h to ${recipientAlmUid.trim()}`,
        itemNumbers: items,
      }),
    };
  }

  if (endpoint === '/api/almodear/clients-to-person') {
    const { recipientAlmUid, recipientName, transfers } = body;
    if (!isValidUid(recipientAlmUid) || !Array.isArray(transfers) || transfers.length === 0) {
      return { ok: false, error: 'Valid recipient UID and transfers are required.' };
    }
    let total = 0;
    for (const t of transfers as { fromAlmUid?: string; hours?: number }[]) {
      if (!isValidUid(t.fromAlmUid) || t.fromAlmUid.trim() === recipientAlmUid.trim()) {
        return { ok: false, error: 'Invalid or self-referential UID in settlement.' };
      }
      total += Number(t.hours || 0);
    }
    return {
      ok: true,
      record: pushOp({
        almUid: recipientAlmUid.trim(),
        userName: String(recipientName || recipientAlmUid).slice(0, 120),
        operation: 'Clients-to-Person Payment',
        endpoint,
        summary: `Settled ${transfers.length} transfers totaling ${total.toFixed(2)}h`,
      }),
    };
  }

  if (endpoint === '/api/almodear/service-location') {
    const { almUid, userName, scope, district, city, country } = body;
    if (!isValidUid(almUid)) {
      return { ok: false, error: 'Valid almUid (ALM-*) is required.' };
    }
    return {
      ok: true,
      record: pushOp({
        almUid: almUid.trim(),
        userName: String(userName || almUid).slice(0, 120),
        operation: 'Service Location Update',
        endpoint,
        summary: `${String(scope || 'district')} · ${String(district || '')}, ${String(
          city || ''
        )}, ${String(country || '')}`,
      }),
    };
  }

  if (endpoint === '/api/almodear/order-confirm') {
    const { buyerAlmUid, buyerName, sellerAlmUid, itemNumber, quantity } = body;
    if (!isValidUid(buyerAlmUid) || !isValidUid(sellerAlmUid)) {
      return { ok: false, error: 'Valid buyer and seller UIDs (ALM-*) are required.' };
    }
    if (buyerAlmUid.trim() === sellerAlmUid.trim()) {
      return { ok: false, error: 'Buyer UID cannot match Seller UID.' };
    }
    return {
      ok: true,
      record: pushOp({
        almUid: buyerAlmUid.trim(),
        userName: String(buyerName || buyerAlmUid).slice(0, 120),
        operation: 'Order Confirmation',
        endpoint,
        summary: `Confirmed ${String(itemNumber || 'ITM-1001')} x${Number(
          quantity || 1
        )} from ${sellerAlmUid.trim()}`,
        itemNumbers: [String(itemNumber || 'ITM-1001')],
      }),
    };
  }

  if (endpoint === '/api/almodear/subscription-cancel') {
    const { buyerAlmUid, buyerName, orderId, itemNumber } = body;
    if (!isValidUid(buyerAlmUid)) {
      return { ok: false, error: 'Valid buyerAlmUid (ALM-*) is required.' };
    }
    return {
      ok: true,
      record: pushOp({
        almUid: buyerAlmUid.trim(),
        userName: String(buyerName || buyerAlmUid).slice(0, 120),
        operation: 'Subscription Cancellation',
        endpoint,
        summary: `Cancelled next cycle for ${String(itemNumber || orderId)} under ${buyerAlmUid.trim()}`,
      }),
    };
  }

  if (endpoint === '/api/almodear/listener/register') {
    const { almUid, userName, platformName } = body;
    if (!isValidUid(almUid)) {
      return { ok: false, error: 'Valid almUid (ALM-*) is required.' };
    }
    return {
      ok: true,
      record: pushOp({
        almUid: almUid.trim(),
        userName: String(userName || almUid).slice(0, 120),
        operation: 'External Listener Registered',
        endpoint,
        summary: `Registered ${String(platformName || 'External Site')}`,
      }),
    };
  }

  if (endpoint === '/api/almodear/listener/trigger') {
    const { almUid, userName, eventType } = body;
    if (!isValidUid(almUid)) {
      return { ok: false, error: 'Valid almUid (ALM-*) is required.' };
    }
    return {
      ok: true,
      record: pushOp({
        almUid: almUid.trim(),
        userName: String(userName || almUid).slice(0, 120),
        operation: 'External Service Triggered',
        endpoint,
        summary: `Dispatched ${String(eventType || 'payment.confirmed')}`,
      }),
    };
  }

  return { ok: false, error: 'Unsupported operation.' };
}

export async function fetchAlmodearOperations(
  filterUid?: string
): Promise<ApiOperationRecord[]> {
  const qs = filterUid?.trim()
    ? `?almUid=${encodeURIComponent(filterUid.trim())}`
    : '';
  try {
    const res = await fetch(`${API_BASE}/api/almodear/operations${qs}`);
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      const data = await res.json();
      return (data.operations || []) as ApiOperationRecord[];
    }
  } catch {
    // Fall back cleanly when static site runs without Express backend
  }
  const local = readLocalOps();
  if (!filterUid?.trim()) return local;
  const q = filterUid.trim().toLowerCase();
  return local.filter((op) => op.almUid.toLowerCase() === q);
}

export async function executeAlmodearWidgetApi(
  endpoint: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; error?: string; record?: ApiOperationRecord }> {
  const headers = await getAuthHeaders();
  let result: { ok: boolean; error?: string; record?: ApiOperationRecord } | null = null;

  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Could not complete request.' };
      }
      result = { ok: true, record: data.record };
    }
  } catch {
    // Static host fallback handled below
  }

  if (!result) {
    result = executeBrowserPersistenceFallback(endpoint, payload);
  }

  if (result.ok && result.record && auth?.currentUser?.uid) {
    await persistApiLogToFirestore(auth.currentUser.uid, result.record);
  }

  return result;
}

export function syncStaticSampleOperations(action: 'clear' | 'restore') {
  if (action === 'clear') {
    writeLocalOps([]);
  } else {
    writeLocalOps(DEFAULT_SAMPLE_OPS);
  }
}
