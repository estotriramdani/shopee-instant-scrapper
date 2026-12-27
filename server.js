const express = require('express');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const DATA_FILE = process.env.DATA_FILE
  ? path.resolve(process.env.DATA_FILE)
  : path.join(__dirname, 'data', 'orders.json');
const DATA_DIR = path.dirname(DATA_FILE);

const app = express();

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

app.use(express.json({ limit: '25mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const ensureDataFile = () => {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ updatedAt: null, orders: [] }, null, 2));
  }
};

const readStore = () => {
  ensureDataFile();
  try {
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    return {
      updatedAt: parsed.updatedAt || null,
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
    };
  } catch (error) {
    console.error('Gagal membaca data orders.json:', error.message);
    return { updatedAt: null, orders: [] };
  }
};

const writeStore = (store) => {
  ensureDataFile();
  store.updatedAt = new Date().toISOString();
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2));
  fs.renameSync(tmpFile, DATA_FILE);
};

const orderKey = (order) => String(order.orderId || order.orderSn || '');

app.get('/api/orders', (req, res) => {
  const store = readStore();
  const pending = store.orders.filter((order) => !order.processed).length;
  res.json({
    updatedAt: store.updatedAt,
    total: store.orders.length,
    pending,
    processed: store.orders.length - pending,
    orders: store.orders,
  });
});

app.post('/api/orders', (req, res) => {
  const incoming = Array.isArray(req.body && req.body.orders) ? req.body.orders : [];
  const validOrders = incoming.filter((order) => order && typeof order === 'object' && orderKey(order));

  if (!validOrders.length) {
    res.status(400).json({ error: 'Tidak ada data pesanan yang valid untuk disimpan' });
    return;
  }

  const store = readStore();
  const now = new Date().toISOString();
  const added = [];
  const replaced = [];

  for (const order of validOrders) {
    const key = orderKey(order);
    const existingIndex = store.orders.findIndex(
      (item) => (order.orderId && String(item.orderId) === String(order.orderId))
        || (order.orderSn && String(item.orderSn) === String(order.orderSn)),
    );

    if (existingIndex >= 0) {
      const previous = store.orders[existingIndex];
      store.orders[existingIndex] = {
        ...order,
        processed: Boolean(previous.processed),
        processedAt: previous.processedAt || null,
        addedAt: previous.addedAt || previous.syncedAt || now,
        syncedAt: now,
      };
      replaced.push(key);
      continue;
    }

    store.orders.push({
      ...order,
      processed: false,
      processedAt: null,
      addedAt: now,
      syncedAt: now,
    });
    added.push(key);
  }

  writeStore(store);

  res.json({
    added: added.length,
    replaced: replaced.length,
    total: store.orders.length,
    addedOrders: added,
    replacedOrders: replaced,
  });
});

app.patch('/api/orders/:id/processed', (req, res) => {
  const store = readStore();
  const order = store.orders.find(
    (item) => String(item.orderId) === req.params.id || String(item.orderSn) === req.params.id,
  );

  if (!order) {
    res.status(404).json({ error: 'Pesanan tidak ditemukan' });
    return;
  }

  const processed = !(req.body && req.body.processed === false);
  order.processed = processed;
  order.processedAt = processed ? new Date().toISOString() : null;
  writeStore(store);

  res.json({ order, updatedAt: store.updatedAt });
});

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Endpoint tidak ditemukan' });
});

app.use((err, req, res, next) => {
  if (err && (err.type === 'entity.parse.failed' || err instanceof SyntaxError)) {
    res.status(400).json({ error: 'Body JSON tidak valid' });
    return;
  }
  console.error(err);
  res.status(500).json({ error: 'Terjadi kesalahan di server' });
});

const server = app.listen(PORT, HOST, () => {
  console.log(`Server berjalan di http://localhost:${PORT}`);
  console.log(`Dashboard: http://localhost:${PORT}`);
  console.log(`Data tersimpan di: ${DATA_FILE}`);

  if (HOST === '127.0.0.1') {
    const ipv6Server = app.listen(PORT, '::1');
    ipv6Server.on('error', () => {});
  }
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} sudah dipakai. Jalankan dengan PORT lain, misalnya PORT=3001 node server.js`);
  } else {
    console.error(error);
  }
  process.exit(1);
});
