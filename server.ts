import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '.data');
const STORE_PATH = path.join(DATA_DIR, 'almodear-api-store.json');
const SUPER_ADMIN_EMAIL = 'amrelyon@gmail.com';

interface ApiOpRecord {
  id: string;
  almUid: string;
  userName: string;
  operation: string;
  endpoint: string;
  summary: string;
  itemNumbers?: string[];
  timestamp: string;
}

interface ListenerRegistration {
  id: string;
  almUid: string;
  userName: string;
  platformName: string;
  webhookUrl: string;
  eventTypes: string[];
  active: boolean;
  createdAt: string;
}

interface PersistedStore {
  operations: ApiOpRecord[];
  listeners: ListenerRegistration[];
}

interface VerifiedAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface AuthedRequest extends Request {
  authUser?: VerifiedAuthUser;
}

function getFirebaseApiKey(): string {
  if (process.env.FIREBASE_API_KEY) return process.env.FIREBASE_API_KEY;
  if (process.env.VITE_FIREBASE_API_KEY) return process.env.VITE_FIREBASE_API_KEY;
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { apiKey?: string };
      return parsed.apiKey || '';
    }
  } catch {
    // Ignore optional local config
  }
  return '';
}

function defaultSeedStore(): PersistedStore {
  return {
    operations: [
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
    ],
    listeners: [
      {
        id: 'LST-101',
        almUid: 'ALM-1',
        userName: 'Amr El-Lyon',
        platformName: 'Cairo Civic Dispatch Hub',
        webhookUrl: 'https://hooks.almodear.network/civic-dispatch',
        eventTypes: ['order.confirmed', 'time.logged', 'service.requested'],
        active: true,
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
      },
    ],
  };
}

function loadStore(): PersistedStore {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      const seed = defaultSeedStore();
      saveStore(seed);
      return seed;
    }
    const raw = JSON.parse(fs.readFileSync(STORE_PATH, 'utf-8')) as Partial<PersistedStore>;
    return {
      operations: Array.isArray(raw.operations) ? raw.operations : [],
      listeners: Array.isArray(raw.listeners) ? raw.listeners : [],
    };
  } catch {
    return defaultSeedStore();
  }
}

function saveStore(store: PersistedStore): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
  } catch {
    // Ignore disk write issues in read-only runtimes
  }
}

const storeState = loadStore();
const operationLogs = storeState.operations;
const listeners = storeState.listeners;

function persistState() {
  saveStore({ operations: operationLogs, listeners });
}

function isValidAlmUid(uid: unknown): uid is string {
  return typeof uid === 'string' && /^ALM-[0-9]+$/.test(uid.trim());
}

function isSafeExternalHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function recordOp(op: Omit<ApiOpRecord, 'id' | 'timestamp'>): ApiOpRecord {
  const entry: ApiOpRecord = {
    ...op,
    id: `OP-${1000 + operationLogs.length + 1}`,
    timestamp: new Date().toISOString(),
  };
  operationLogs.unshift(entry);
  if (operationLogs.length > 200) operationLogs.pop();
  persistState();
  return entry;
}

async function verifyBearerAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const apiKey = getFirebaseApiKey();
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!apiKey) {
    // Fallback only if no Firebase config exists in server environment
    return next();
  }

  if (!token) {
    res.status(401).json({ error: 'Google Sign-In Bearer token is required to execute Almodear API services.' });
    return;
  }

  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: token }),
      }
    );
    if (!verifyRes.ok) {
      res.status(401).json({ error: 'Invalid or expired Google Sign-In session token.' });
      return;
    }
    const verifyJson = (await verifyRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = verifyJson.users?.[0];
    if (!user?.localId || !user.emailVerified) {
      res.status(403).json({ error: 'Verified Google account required.' });
      return;
    }
    req.authUser = {
      uid: user.localId,
      email: (user.email || '').toLowerCase(),
      emailVerified: Boolean(user.emailVerified),
    };
    next();
  } catch {
    res.status(503).json({ error: 'Unable to verify session token.' });
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/almodear/operations', (req, res) => {
    const almUid = typeof req.query.almUid === 'string' ? req.query.almUid.trim() : '';
    const filtered = almUid
      ? operationLogs.filter((op) => op.almUid.toLowerCase() === almUid.toLowerCase())
      : operationLogs;
    res.json({ operations: filtered, listeners });
  });

  app.post('/api/almodear/time-availability', verifyBearerAuth, (req: AuthedRequest, res) => {
    const { almUid, userName, hours, isOnline, scope } = req.body ?? {};
    if (!isValidAlmUid(almUid) || typeof userName !== 'string' || !userName.trim()) {
      res.status(400).json({ error: 'Valid almUid (ALM-*) and userName are required.' });
      return;
    }
    const hrs = Number(hours ?? 0);
    if (Number.isNaN(hrs) || hrs < 0 || hrs > 24) {
      res.status(400).json({ error: 'Hours must be between 0 and 24.' });
      return;
    }
    const op = recordOp({
      almUid: almUid.trim(),
      userName: userName.trim().slice(0, 120),
      operation: 'Time Availability Log',
      endpoint: '/api/almodear/time-availability',
      summary: `${isOnline ? 'Online' : 'Offline'} · ${hrs}h logged (${String(scope || 'district')})`,
    });
    res.json({ ok: true, record: op });
  });

  app.post('/api/almodear/client-time', verifyBearerAuth, (req: AuthedRequest, res) => {
    const { providerAlmUid, providerName, clientAlmUid, durationHours, serviceTitle } = req.body ?? {};
    if (!isValidAlmUid(providerAlmUid) || !isValidAlmUid(clientAlmUid)) {
      res.status(400).json({ error: 'Valid providerAlmUid and clientAlmUid (ALM-*) are required.' });
      return;
    }
    if (providerAlmUid.trim() === clientAlmUid.trim()) {
      res.status(403).json({ error: 'Self-service violation: A UID cannot serve its own UID.' });
      return;
    }
    const hrs = Number(durationHours ?? 0);
    if (Number.isNaN(hrs) || hrs <= 0 || hrs > 24) {
      res.status(400).json({ error: 'durationHours must be between 0.1 and 24.' });
      return;
    }
    const op = recordOp({
      almUid: providerAlmUid.trim(),
      userName: String(providerName || providerAlmUid).slice(0, 120),
      operation: 'Client Time Log',
      endpoint: '/api/almodear/client-time',
      summary: `Served ${clientAlmUid.trim()} for ${hrs}h · ${String(serviceTitle || 'Service').slice(0, 80)}`,
    });
    res.json({ ok: true, record: op });
  });

  app.post('/api/almodear/p2p-payment', verifyBearerAuth, (req: AuthedRequest, res) => {
    const { senderAlmUid, senderName, recipientAlmUid, hoursAmount, itemNumbers } = req.body ?? {};
    if (!isValidAlmUid(senderAlmUid) || !isValidAlmUid(recipientAlmUid)) {
      res.status(400).json({ error: 'Valid senderAlmUid and recipientAlmUid are required.' });
      return;
    }
    if (senderAlmUid.trim() === recipientAlmUid.trim()) {
      res.status(403).json({ error: 'Self-payment blocked: Sender and recipient UID cannot match.' });
      return;
    }
    const hrs = Number(hoursAmount ?? 0);
    if (Number.isNaN(hrs) || hrs <= 0) {
      res.status(400).json({ error: 'hoursAmount must be greater than 0.' });
      return;
    }
    const items = Array.isArray(itemNumbers) ? itemNumbers.map((i) => String(i).slice(0, 32)) : undefined;
    const op = recordOp({
      almUid: senderAlmUid.trim(),
      userName: String(senderName || senderAlmUid).slice(0, 120),
      operation: 'Person-to-Person Payment',
      endpoint: '/api/almodear/p2p-payment',
      summary: `Transferred ${hrs}h to ${recipientAlmUid.trim()}${items?.length ? ` · Items: ${items.join(', ')}` : ''}`,
      itemNumbers: items,
    });
    res.json({ ok: true, record: op });
  });

  app.post('/api/almodear/clients-to-person', verifyBearerAuth, (req: AuthedRequest, res) => {
    const { recipientAlmUid, recipientName, transfers } = req.body ?? {};
    if (!isValidAlmUid(recipientAlmUid) || !Array.isArray(transfers) || transfers.length === 0) {
      res.status(400).json({ error: 'recipientAlmUid and non-empty transfers array are required.' });
      return;
    }
    let total = 0;
    for (const t of transfers) {
      if (!isValidAlmUid(t?.fromAlmUid) || t.fromAlmUid.trim() === recipientAlmUid.trim()) {
        res.status(400).json({ error: 'Invalid or self-referential transfer UID in batch.' });
        return;
      }
      total += Number(t.hours || 0);
    }
    const op = recordOp({
      almUid: recipientAlmUid.trim(),
      userName: String(recipientName || recipientAlmUid).slice(0, 120),
      operation: 'Clients-to-Person Payment',
      endpoint: '/api/almodear/clients-to-person',
      summary: `Settled ${transfers.length} client/associate transfers totaling ${total.toFixed(2)}h`,
    });
    res.json({ ok: true, record: op });
  });

  app.post('/api/almodear/service-location', verifyBearerAuth, (req: AuthedRequest, res) => {
    const { almUid, userName, scope, country, city, district, lat, lng } = req.body ?? {};
    if (!isValidAlmUid(almUid)) {
      res.status(400).json({ error: 'Valid almUid is required.' });
      return;
    }
    const op = recordOp({
      almUid: almUid.trim(),
      userName: String(userName || almUid).slice(0, 120),
      operation: 'Service Location Update',
      endpoint: '/api/almodear/service-location',
      summary: `${String(scope || 'district')} · ${String(district || '')}, ${String(city || '')}, ${String(country || '')} (${Number(lat || 0).toFixed(3)}, ${Number(lng || 0).toFixed(3)})`,
    });
    res.json({ ok: true, record: op });
  });

  app.post('/api/almodear/order-confirm', verifyBearerAuth, (req: AuthedRequest, res) => {
    const { buyerAlmUid, buyerName, sellerAlmUid, itemNumber, quantity } = req.body ?? {};
    if (!isValidAlmUid(buyerAlmUid) || !isValidAlmUid(sellerAlmUid) || typeof itemNumber !== 'string') {
      res.status(400).json({ error: 'buyerAlmUid, sellerAlmUid, and itemNumber are required.' });
      return;
    }
    if (buyerAlmUid.trim() === sellerAlmUid.trim()) {
      res.status(403).json({ error: 'Buyer UID cannot match Seller UID.' });
      return;
    }
    const op = recordOp({
      almUid: buyerAlmUid.trim(),
      userName: String(buyerName || buyerAlmUid).slice(0, 120),
      operation: 'Order Confirmation',
      endpoint: '/api/almodear/order-confirm',
      summary: `Confirmed ${itemNumber.trim()} x${Number(quantity || 1)} from ${sellerAlmUid.trim()}`,
      itemNumbers: [itemNumber.trim()],
    });
    res.json({ ok: true, record: op });
  });

  app.post('/api/almodear/subscription-cancel', verifyBearerAuth, (req: AuthedRequest, res) => {
    const { buyerAlmUid, buyerName, orderId, itemNumber } = req.body ?? {};
    if (!isValidAlmUid(buyerAlmUid) || typeof orderId !== 'string') {
      res.status(400).json({ error: 'buyerAlmUid and orderId are required.' });
      return;
    }
    const op = recordOp({
      almUid: buyerAlmUid.trim(),
      userName: String(buyerName || buyerAlmUid).slice(0, 120),
      operation: 'Subscription Cancellation',
      endpoint: '/api/almodear/subscription-cancel',
      summary: `Cancelled next cycle for ${String(itemNumber || orderId)} under ${buyerAlmUid.trim()}`,
      itemNumbers: itemNumber ? [String(itemNumber)] : undefined,
    });
    res.json({ ok: true, record: op });
  });

  app.post('/api/almodear/listener/register', verifyBearerAuth, (req: AuthedRequest, res) => {
    const { almUid, userName, platformName, webhookUrl, eventTypes } = req.body ?? {};
    if (!isValidAlmUid(almUid) || typeof platformName !== 'string' || typeof webhookUrl !== 'string') {
      res.status(400).json({ error: 'almUid, platformName, and webhookUrl are required.' });
      return;
    }
    if (!isSafeExternalHttpUrl(webhookUrl)) {
      res.status(400).json({ error: 'webhookUrl must be a valid public http(s) URL.' });
      return;
    }
    const reg: ListenerRegistration = {
      id: `LST-${100 + listeners.length + 1}`,
      almUid: almUid.trim(),
      userName: String(userName || almUid).slice(0, 120),
      platformName: platformName.trim().slice(0, 120),
      webhookUrl: webhookUrl.trim().slice(0, 300),
      eventTypes: Array.isArray(eventTypes) ? eventTypes.map((e) => String(e).slice(0, 50)) : ['service.requested'],
      active: true,
      createdAt: new Date().toISOString(),
    };
    listeners.unshift(reg);
    persistState();
    const op = recordOp({
      almUid: reg.almUid,
      userName: reg.userName,
      operation: 'External Listener Registered',
      endpoint: '/api/almodear/listener/register',
      summary: `Registered ${reg.platformName} (${reg.eventTypes.join(', ')})`,
    });
    res.json({ ok: true, listener: reg, record: op });
  });

  app.post('/api/almodear/listener/trigger', verifyBearerAuth, async (req: AuthedRequest, res) => {
    const { almUid, userName, listenerId, eventType, payload } = req.body ?? {};
    if (!isValidAlmUid(almUid)) {
      res.status(400).json({ error: 'Valid almUid is required.' });
      return;
    }
    const target = listeners.find((l) => l.id === listenerId) ?? listeners[0];
    let deliveryNote = 'Queued webhook dispatch';

    if (target && isSafeExternalHttpUrl(target.webhookUrl)) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      try {
        const hookRes = await fetch(target.webhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Almodear-Event': String(eventType || 'service.triggered'),
            'X-Almodear-UID': almUid.trim(),
          },
          body: JSON.stringify({
            event: String(eventType || 'service.triggered'),
            almUid: almUid.trim(),
            timestamp: new Date().toISOString(),
            payload: payload || {},
          }),
          signal: controller.signal,
        });
        deliveryNote = `HTTP ${hookRes.status}`;
      } catch {
        deliveryNote = 'Recorded (remote endpoint unreachable)';
      } finally {
        clearTimeout(timeout);
      }
    }

    const op = recordOp({
      almUid: almUid.trim(),
      userName: String(userName || almUid).slice(0, 120),
      operation: 'External Service Triggered',
      endpoint: '/api/almodear/listener/trigger',
      summary: `Dispatched ${String(eventType || 'service.triggered')} to ${target ? target.platformName : 'External Listener'} [${deliveryNote}]`,
    });
    res.json({
      ok: true,
      dispatchedTo: target?.platformName || 'External Listener',
      deliveryNote,
      record: op,
    });
  });

  app.post('/api/almodear/admin/mock-data', verifyBearerAuth, (req: AuthedRequest, res) => {
    if (req.authUser && req.authUser.email !== SUPER_ADMIN_EMAIL) {
      res.status(403).json({ error: 'Root Super Admin privileges required to reset network dataset.' });
      return;
    }
    const { action, adminAlmUid } = req.body ?? {};
    if (action === 'clear') {
      operationLogs.length = 0;
      listeners.length = 0;
      persistState();
      res.json({ ok: true, action: 'clear', operations: operationLogs, listeners });
      return;
    }
    if (action === 'restore') {
      const seed = defaultSeedStore();
      operationLogs.length = 0;
      listeners.length = 0;
      operationLogs.push(...seed.operations);
      if (isValidAlmUid(adminAlmUid) && operationLogs[0]) {
        operationLogs[0].almUid = adminAlmUid;
      }
      listeners.push(...seed.listeners);
      persistState();
      res.json({ ok: true, action: 'restore', operations: operationLogs, listeners });
      return;
    }
    res.status(400).json({ error: 'action must be "clear" or "restore".' });
  });

  // Serve Embeddable JS SDK for the Almodear General Widget Button
  app.get('/almodear-widget-sdk.js', (_req, res) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    const sdkSource = `(function(){
  var s = document.currentScript;
  if (!s) return;
  var origin = (new URL(s.src)).origin;
  var ownerUid = s.getAttribute('data-owner-uid') || 'ALM-1';
  var mode = s.getAttribute('data-mode') || 'owner_to_user';
  var services = s.getAttribute('data-services') || 'order_confirm,p2p_pay,client_time,clients_batch,time_availability,service_location,subscription_cancel,listener_trigger';
  var label = s.getAttribute('data-label') || 'Pay & Deal with Almodear';
  var targetId = s.getAttribute('data-target') || 'almodear-widget-root';
  var host = document.getElementById(targetId) || s.parentElement;
  if (!host) return;

  var btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = label;
  btn.style.cssText = 'display:inline-flex;align-items:center;gap:8px;padding:10px 18px;border-radius:12px;border:1px solid #C5A45E;background:#9E7B32;color:#FFFFFF;font-family:system-ui,-apple-system,sans-serif;font-size:13px;font-weight:600;cursor:pointer;box-shadow:0 4px 14px rgba(158,123,50,0.28);';
  host.appendChild(btn);

  var overlay = null;
  function closeModal(){
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    overlay = null;
  }

  btn.addEventListener('click', function(){
    if (overlay) { closeModal(); return; }
    overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:999999;background:rgba(0,0,0,0.55);display:flex;align-items:center;justify-content:center;padding:16px;';
    var box = document.createElement('div');
    box.style.cssText = 'width:100%;max-width:440px;background:#FFFFFF;border:1px solid #C5A45E;border-radius:16px;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,0.35);';
    var topBar = document.createElement('div');
    topBar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:10px 14px;background:#FAF6EC;border-bottom:1px solid rgba(197,164,94,0.35);font-family:system-ui,sans-serif;font-size:12px;font-weight:600;color:#8A6924;';
    var titleEl = document.createElement('span');
    titleEl.textContent = 'Almodear Network Services';
    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = 'Close';
    closeBtn.style.cssText = 'border:1px solid #C5A45E;background:#FFFFFF;color:#333;border-radius:8px;padding:4px 10px;font-size:11px;cursor:pointer;';
    closeBtn.addEventListener('click', closeModal);
    topBar.appendChild(titleEl);
    topBar.appendChild(closeBtn);

    var iframe = document.createElement('iframe');
    iframe.src = origin + '/?widget=1&open=1&ownerUid=' + encodeURIComponent(ownerUid) + '&mode=' + encodeURIComponent(mode) + '&services=' + encodeURIComponent(services);
    iframe.style.cssText = 'width:100%;height:520px;border:0;display:block;';
    iframe.title = 'Almodear General Services Widget';

    box.appendChild(topBar);
    box.appendChild(iframe);
    overlay.appendChild(box);
    overlay.addEventListener('click', function(ev){ if (ev.target === overlay) closeModal(); });
    document.body.appendChild(overlay);
  });
})();`;
    res.send(sdkSource);
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Almodear server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Almodear server:', err);
  process.exit(1);
});
