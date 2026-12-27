(() => {
  const SERVER_URL = 'http://localhost:3000';
  const NETWORK_IDLE_MS = 450;
  const MAX_WAIT_MS = 30000;
  const MIN_DELAY_MS = 3 * 60 * 1000;
  const MAX_DELAY_MS = 6 * 60 * 1000;

  const cleanText = (value) => (value || '').replace(/\s+/g, ' ').trim();
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const pick = (root, selectors) => {
    for (const selector of selectors) {
      const el = root.querySelector(selector);
      if (el) return el;
    }
    return null;
  };

  const pickAll = (root, selectors) => {
    for (const selector of selectors) {
      const els = Array.from(root.querySelectorAll(selector));
      if (els.length) return els;
    }
    return [];
  };

  const textOf = (root, selectors) => {
    const el = pick(root, selectors);
    const text = el ? cleanText(el.textContent) : '';
    return text || null;
  };

  const isVisible = (el) => {
    if (!el || !el.isConnected) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
    return el.getClientRects().length > 0;
  };

  const findCards = () => {
    const scopes = [
      document.querySelector('.table-body-wrapper'),
      document.querySelector('[class*="table-body"]'),
      document,
    ].filter(Boolean);

    for (const scope of scopes) {
      const cards = Array.from(scope.querySelectorAll('[data-testid="order-item"], .order-card'))
        .filter((el) => el.querySelector('[data-testid="order-card-header"], .order-card-header'));
      if (cards.length) return cards;
    }

    return Array.from(document.querySelectorAll('[data-testid="order-card-header"], .order-card-header'))
      .map((header) => header.closest('[data-testid="order-item"], .order-card, a') || header.parentElement)
      .filter(Boolean);
  };

  const parseCard = (card) => {
    const header = pick(card, ['[data-testid="order-card-header"]', '.order-card-header']) || card;
    const itemScope = pick(card, ['[data-testid="order-item-infos"]', '.order-item-infos', '.item-infos-col']) || card;
    const paymentScope = pick(card, ['[data-testid="order-payment-info"]', '.order-payment-info', '.payment-info-col']) || card;
    const statusScope = pick(card, ['.order-status-info-v2', '.status-info-col']) || card;
    const fulfillmentScope = pick(card, ['[data-testid="order-fulfilment-info"]', '.order-fulfilment-info', '.fulfillment-info-col']) || card;

    const avatarEl = pick(header, ['img.buyer-portrait', '.buyer-portrait']);
    const itemEls = pickAll(itemScope, ['.item-list .item', '.item']);
    const linkEl = card.matches('a[href]') ? card : pick(card, ['a[href]']);
    const href = cleanText(linkEl ? linkEl.getAttribute('href') : '');
    const packageEl = card.closest('[data-testid^="package-card-"]');
    const packageId = packageEl ? packageEl.getAttribute('data-testid').replace('package-card-', '') : null;
    const orderSnRaw = textOf(card, ['.order-sn']);

    let orderUrl = null;
    if (href) {
      try {
        orderUrl = new URL(href, location.href).href;
      } catch (error) {
        orderUrl = href;
      }
    }

    return {
      orderId: packageId || (href.match(/order\/(\d+)/) || [])[1] || null,
      orderSn: orderSnRaw ? orderSnRaw.replace(/^No\.\s*Pesanan\s*/i, '') : null,
      shortCode: textOf(card, ['.short-code']),
      orderUrl,
      buyer: {
        username: textOf(header, ['.buyer-username']),
        avatar: avatarEl ? avatarEl.getAttribute('src') : null,
      },
      items: itemEls.map((item) => {
        const imageEl = pick(item, ['img.item-image', '.item-image', 'img']);
        const variationRaw = textOf(item, ['.item-description']);
        return {
          name: textOf(item, ['.item-name']),
          variation: variationRaw ? variationRaw.replace(/^Variasi:\s*/i, '') : null,
          quantity: textOf(item, ['.item-amount']),
          image: imageEl ? imageEl.getAttribute('src') : null,
        };
      }),
      totalPrice: textOf(paymentScope, ['.total-price']),
      paymentMethod: textOf(paymentScope, ['.payment-method']),
      status: textOf(statusScope, ['.status']),
      statusDescription: textOf(statusScope, ['.status-description']),
      fulfillment: {
        channelName: textOf(fulfillmentScope, ['.maksed-channel-name']),
        channelDetail: textOf(fulfillmentScope, ['.fulfilment-channel-name']),
        shipOutMode: textOf(fulfillmentScope, ['.ship-out-mode']),
        trackingNumbers: pickAll(fulfillmentScope, ['.tracking-number'])
          .map((el) => cleanText(el.textContent))
          .filter(Boolean),
      },
    };
  };

  const scrapeOrders = () => {
    const cards = findCards();
    return {
      scrapedAt: new Date().toISOString(),
      sourceUrl: location.href,
      totalOrders: cards.length,
      orders: cards.map(parseCard),
    };
  };

  const findTerapkanButton = () => {
    const direct = document.querySelector('[data-testid="order-list-search"]');
    if (direct) return direct;
    return Array.from(document.querySelectorAll('button'))
      .find((button) => cleanText(button.textContent) === 'Terapkan') || null;
  };

  const findListScope = () => document.querySelector('.table-body-wrapper')
    || document.querySelector('[class*="table-body"]')
    || document.querySelector('[data-testid="order-list-table-skeleton"]')
    || document;

  const findLoadingIndicator = () => {
    const selector = '[aria-busy="true"], [class*="skeleton"], [class*="spinner"], [class*="loading"]';
    return Array.from(document.querySelectorAll(selector)).find(isVisible) || null;
  };

  const hasEmptyState = () => {
    const scope = findListScope();
    if (Array.from(scope.querySelectorAll('[class*="empty"]')).some(isVisible)) return true;
    if (findCards().length > 0) return false;
    const text = cleanText(scope.textContent);
    return /(belum ada pesanan|tidak ada pesanan|pesanan tidak ditemukan|tidak ditemukan)/i.test(text);
  };

  const createNetworkTracker = () => {
    const state = { pending: 0, lastActivity: Date.now() };
    const originalFetch = window.fetch;
    const originalOpen = XMLHttpRequest.prototype.open;
    const originalSend = XMLHttpRequest.prototype.send;

    const markStart = () => {
      state.pending += 1;
      state.lastActivity = Date.now();
    };
    const markEnd = () => {
      state.pending = Math.max(0, state.pending - 1);
      state.lastActivity = Date.now();
    };

    window.fetch = function (...args) {
      markStart();
      let promise;
      try {
        promise = originalFetch.apply(this, args);
      } catch (error) {
        markEnd();
        throw error;
      }
      return promise.finally(markEnd);
    };

    XMLHttpRequest.prototype.open = function (...args) {
      this.__trackedByScraper = true;
      return originalOpen.apply(this, args);
    };
    XMLHttpRequest.prototype.send = function (...args) {
      if (this.__trackedByScraper) {
        markStart();
        this.addEventListener('loadend', markEnd, { once: true });
      }
      return originalSend.apply(this, args);
    };

    const restore = () => {
      window.fetch = originalFetch;
      XMLHttpRequest.prototype.open = originalOpen;
      XMLHttpRequest.prototype.send = originalSend;
    };

    return { state, restore };
  };

  const waitForRefreshComplete = async (tracker) => {
    const startedAt = Date.now();
    let lastCardCount = findCards().length;
    let stableSince = Date.now();

    while (Date.now() - startedAt < MAX_WAIT_MS) {
      const cards = findCards().length;
      const loading = findLoadingIndicator();
      const contentReady = cards > 0 || hasEmptyState();
      const networkIdle = tracker.state.pending === 0
        && Date.now() - tracker.state.lastActivity >= NETWORK_IDLE_MS;

      if (cards !== lastCardCount) {
        lastCardCount = cards;
        stableSince = Date.now();
      }

      const uiSettled = !loading && contentReady && Date.now() - stableSince >= 600;

      if (uiSettled && networkIdle) {
        await sleep(200);
        if (!findLoadingIndicator() && tracker.state.pending === 0) return true;
      }

      await sleep(100);
    }

    return false;
  };

  const ensureServerReachable = async () => {
    try {
      const response = await fetch(`${SERVER_URL}/api/orders`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(`Server merespons ${response.status}`);
    } catch (error) {
      throw new Error(
        `Tidak bisa terhubung ke server di ${SERVER_URL}. Pastikan server sudah berjalan ("npm start" atau "node server.js") dan izinkan akses jaringan lokal bila browser meminta. Detail: ${error.message}`,
      );
    }
  };

  const postOrders = async (payload) => {
    const response = await fetch(`${SERVER_URL}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      let message = `Server merespons ${response.status}`;
      try {
        const body = await response.json();
        if (body && body.error) message = body.error;
      } catch (error) {
        message = `${message} ${response.statusText}`;
      }
      throw new Error(message);
    }

    return response.json();
  };

  if (window.__shopeeOrders && typeof window.__shopeeOrders.stop === 'function') {
    try {
      window.__shopeeOrders.stop();
    } catch (error) {}
  }
  const existingWidget = document.getElementById('shopee-scraper-widget');
  if (existingWidget) existingWidget.remove();

  const createWidget = () => {
    const host = document.createElement('div');
    host.id = 'shopee-scraper-widget';
    const shadow = host.attachShadow({ mode: 'open' });

    shadow.innerHTML = `
      <style>
        :host {
          all: initial;
          display: block;
          position: fixed;
          right: 16px;
          bottom: 16px;
          z-index: 2147483647;
          width: min(340px, calc(100vw - 32px));
          color-scheme: light;
        }
        * { box-sizing: border-box; }
        .widget {
          --bg: #fffefd;
          --muted-bg: #f4efeb;
          --border: #ded8d2;
          --control: #92877d;
          --text: #251e19;
          --muted: #635851;
          --accent: #b93917;
          --accent-hover: #9d2602;
          --accent-soft: #fee8de;
          --success: #1b6231;
          --success-soft: #dff6e2;
          --danger: #a12628;
          --danger-soft: #ffeae8;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, "Helvetica Neue", Arial, sans-serif;
          font-size: 12px;
          line-height: 1.45;
          color: var(--text);
          background: var(--bg);
          border: 1px solid var(--control);
          border-radius: 8px;
          box-shadow: 0 2px 10px rgba(37, 30, 25, 0.18);
          padding: 12px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .title { font-size: 13px; font-weight: 650; }
        .badge {
          flex: none;
          padding: 1px 8px;
          border-radius: 4px;
          background: var(--muted-bg);
          color: var(--muted);
          font-size: 11px;
          font-weight: 600;
          line-height: 1.5;
          white-space: nowrap;
        }
        .widget[data-tone="running"] .badge { background: var(--accent-soft); color: var(--accent-hover); }
        .widget[data-tone="success"] .badge { background: var(--success-soft); color: var(--success); }
        .widget[data-tone="error"] .badge { background: var(--danger-soft); color: var(--danger); }
        .message { margin: 0; color: var(--muted); overflow-wrap: anywhere; }
        .steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 5px; }
        .steps li { display: flex; align-items: flex-start; gap: 8px; }
        .icon {
          flex: none;
          width: 16px;
          height: 16px;
          margin-top: 1px;
          border-radius: 50%;
          border: 1.5px solid var(--border);
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        .label { flex: 1; min-width: 0; color: var(--muted); }
        .detail { flex: none; max-width: 132px; color: var(--muted); font-size: 11px; text-align: right; overflow-wrap: anywhere; }
        li[data-state="active"] .label,
        li[data-state="done"] .label,
        li[data-state="error"] .label { color: var(--text); font-weight: 600; }
        li[data-state="active"] .icon { border-color: var(--accent); }
        li[data-state="active"] .icon::after {
          content: "";
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: var(--accent);
          animation: pulse 1.1s ease-in-out infinite;
        }
        li[data-state="done"] .icon { border-color: var(--success); background: var(--success); }
        li[data-state="done"] .icon::after {
          content: "";
          width: 4px;
          height: 7px;
          margin-top: -2px;
          border-right: 1.5px solid var(--bg);
          border-bottom: 1.5px solid var(--bg);
          transform: rotate(45deg);
        }
        li[data-state="error"] .icon { border-color: var(--danger); background: var(--danger); }
        li[data-state="error"] .icon::after { content: "!"; color: var(--bg); font-size: 10px; font-weight: 700; line-height: 1; }
        .foot {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding-top: 8px;
          border-top: 1px solid var(--border);
        }
        .countdown { min-width: 0; color: var(--muted); font-variant-numeric: tabular-nums; }
        .toggle {
          flex: none;
          appearance: none;
          border: 1px solid var(--control);
          background: var(--bg);
          color: var(--text);
          border-radius: 6px;
          padding: 4px 10px;
          min-height: 28px;
          font: inherit;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
        }
        .toggle:hover { background: var(--muted-bg); }
        .toggle:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
        @keyframes pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.45; transform: scale(0.8); }
        }
        @media (prefers-reduced-motion: reduce) {
          li[data-state="active"] .icon::after { animation: none; }
        }
      </style>
      <div class="widget" data-tone="idle" role="region" aria-label="Status scrape pesanan">
        <div class="head">
          <span class="title">Scrape Pesanan Instant</span>
          <span class="badge">Siap</span>
        </div>
        <p class="message">Menyiapkan…</p>
        <ol class="steps">
          <li data-step="server"><span class="icon"></span><span class="label">Cek koneksi server</span><span class="detail"></span></li>
          <li data-step="apply"><span class="icon"></span><span class="label">Klik Terapkan</span><span class="detail"></span></li>
          <li data-step="wait"><span class="icon"></span><span class="label">Tunggu daftar dimuat</span><span class="detail"></span></li>
          <li data-step="scrape"><span class="icon"></span><span class="label">Ambil data pesanan</span><span class="detail"></span></li>
          <li data-step="send"><span class="icon"></span><span class="label">Kirim ke server</span><span class="detail"></span></li>
        </ol>
        <div class="foot">
          <span class="countdown"></span>
          <button class="toggle" type="button">Berhenti</button>
        </div>
      </div>
    `;

    (document.body || document.documentElement).appendChild(host);

    const root = shadow.querySelector('.widget');
    const badge = shadow.querySelector('.badge');
    const message = shadow.querySelector('.message');
    const countdown = shadow.querySelector('.countdown');
    const toggle = shadow.querySelector('.toggle');
    const stepEls = new Map(Array.from(shadow.querySelectorAll('[data-step]')).map((li) => [li.dataset.step, li]));

    return {
      host,
      setStatus(text, tone = 'idle') {
        badge.textContent = text;
        root.dataset.tone = tone;
      },
      setMessage(text) {
        message.textContent = text;
      },
      setCountdown(text) {
        countdown.textContent = text;
      },
      setToggleLabel(text) {
        toggle.textContent = text;
      },
      onToggle(handler) {
        toggle.addEventListener('click', handler);
      },
      resetSteps() {
        for (const li of stepEls.values()) {
          li.dataset.state = 'pending';
          li.querySelector('.detail').textContent = '';
        }
      },
      setStep(id, stepState, detail = '') {
        const li = stepEls.get(id);
        if (!li) return;
        li.dataset.state = stepState;
        li.querySelector('.detail').textContent = detail;
      },
    };
  };

  const widget = createWidget();
  const randomDelayMs = () => MIN_DELAY_MS + Math.floor(Math.random() * (MAX_DELAY_MS - MIN_DELAY_MS + 1));
  const formatDuration = (ms) => {
    const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
    const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
    const seconds = String(totalSeconds % 60).padStart(2, '0');
    return `${minutes}:${seconds}`;
  };

  let syncInFlight = false;

  const sync = async () => {
    if (syncInFlight) {
      throw new Error('Scrape sebelumnya masih berjalan.');
    }
    syncInFlight = true;
    widget.resetSteps();
    widget.setStatus('Berjalan', 'running');
    widget.setMessage('Memeriksa koneksi server…');
    widget.setCountdown('Sedang berjalan…');

    try {
      const button = findTerapkanButton();
      if (!button) {
        widget.setStep('apply', 'error', 'Tidak ditemukan');
        throw new Error('Tombol "Terapkan" tidak ditemukan di halaman ini.');
      }

      widget.setStep('server', 'active');
      try {
        await ensureServerReachable();
        widget.setStep('server', 'done', 'Terhubung');
      } catch (error) {
        widget.setStep('server', 'error', 'Gagal terhubung');
        throw error;
      }

      console.log('Klik "Terapkan" untuk memuat ulang daftar pesanan...');
      const tracker = createNetworkTracker();
      let refreshed = false;
      try {
        button.click();
        widget.setStep('apply', 'done', 'Diklik');
        widget.setStep('wait', 'active');
        widget.setMessage('Menunggu daftar pesanan selesai dimuat…');
        refreshed = await waitForRefreshComplete(tracker);
      } catch (error) {
        widget.setStep('wait', 'error', 'Gagal menunggu');
        throw error;
      } finally {
        tracker.restore();
      }

      if (refreshed) {
        widget.setStep('wait', 'done', 'Daftar selesai dimuat');
        console.log('Daftar pesanan selesai dimuat ulang.');
      } else {
        widget.setStep('wait', 'done', 'Timeout, lanjut');
        widget.setMessage('Konten belum selesai dimuat dalam batas waktu, melanjutkan dengan data yang ada.');
        console.warn('Konten belum selesai dimuat dalam batas waktu, melanjutkan dengan data yang ada.');
      }

      widget.setStep('scrape', 'active');
      widget.setMessage('Mengambil data pesanan dari halaman…');
      const snapshot = scrapeOrders();
      window.__scrapedOrders = snapshot;
      widget.setStep('scrape', 'done', `${snapshot.orders.length} pesanan`);
      console.log(`Mengambil ${snapshot.orders.length} pesanan dari halaman.`);
      console.table(snapshot.orders.map((order) => ({
        orderId: order.orderId,
        buyer: order.buyer.username,
        orderSn: order.orderSn,
        totalPrice: order.totalPrice,
        payment: order.paymentMethod,
        status: order.status,
        courier: order.fulfillment.channelDetail,
        tracking: order.fulfillment.trackingNumbers.join(', '),
      })));

      if (!snapshot.orders.length) {
        widget.setStep('send', 'done', 'Tidak ada pesanan');
        widget.setStatus('Selesai', 'success');
        widget.setMessage('Tidak ada pesanan yang ditemukan, tidak mengirim apa pun ke server.');
        widget.setCountdown('');
        console.warn('Tidak ada pesanan yang ditemukan, tidak mengirim apa pun ke server.');
        return { added: 0, replaced: 0, total: null, addedOrders: [], replacedOrders: [] };
      }

      widget.setStep('send', 'active');
      widget.setMessage('Mengirim data pesanan ke server…');
      let result;
      try {
        result = await postOrders({
          scrapedAt: snapshot.scrapedAt,
          sourceUrl: snapshot.sourceUrl,
          orders: snapshot.orders,
        });
      } catch (error) {
        widget.setStep('send', 'error', 'Gagal mengirim');
        throw new Error(`Gagal mengirim ke server (${SERVER_URL}). Pastikan server berjalan dengan "node server.js" dan izinkan akses jaringan lokal bila browser meminta. Detail: ${error.message}`);
      }

      widget.setStep('send', 'done', `${result.added} baru, ${result.replaced} diperbarui`);
      widget.setStatus('Selesai', 'success');
      widget.setMessage(`Selesai: ${result.added} pesanan baru, ${result.replaced} diperbarui. Total di server: ${result.total}.`);
      widget.setCountdown('');
      console.log(`Server: ${result.added} pesanan baru ditambahkan, ${result.replaced} diperbarui. Total di server: ${result.total}.`);
      if (result.addedOrders.length) {
        console.log('Pesanan baru:', result.addedOrders.join(', '));
      }

      return result;
    } catch (error) {
      widget.setStatus('Gagal', 'error');
      widget.setMessage(error.message || String(error));
      widget.setCountdown('');
      throw error;
    } finally {
      syncInFlight = false;
    }
  };

  let loopActive = false;
  let runTimeout = null;
  let countdownTimer = null;
  let nextRunAt = null;
  let countdownPrefix = 'Scrape berikutnya dalam';

  const clearSchedule = () => {
    if (runTimeout) {
      clearTimeout(runTimeout);
      runTimeout = null;
    }
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
    nextRunAt = null;
  };

  const updateCountdown = () => {
    if (!nextRunAt) return;
    widget.setCountdown(`${countdownPrefix} ${formatDuration(nextRunAt - Date.now())}`);
  };

  const scheduleNextRun = (prefix) => {
    clearSchedule();
    countdownPrefix = prefix;
    const delay = randomDelayMs();
    nextRunAt = Date.now() + delay;
    updateCountdown();
    countdownTimer = setInterval(updateCountdown, 1000);
    runTimeout = setTimeout(() => {
      runTimeout = null;
      runCycle();
    }, delay);
  };

  const runCycle = async () => {
    if (!loopActive) return;
    clearSchedule();
    try {
      await sync();
      if (loopActive) scheduleNextRun('Scrape berikutnya dalam');
    } catch (error) {
      console.error(`[scrape-orders] ${error.message || error}`);
      if (loopActive) scheduleNextRun('Coba lagi dalam');
    }
  };

  const start = () => {
    loopActive = true;
    widget.setToggleLabel('Berhenti');
    if (!syncInFlight) runCycle();
  };

  const stop = () => {
    loopActive = false;
    clearSchedule();
    widget.setStatus('Berhenti', 'idle');
    widget.setMessage('Loop scrape dihentikan. Tekan "Mulai lagi" untuk melanjutkan.');
    widget.setCountdown('');
    widget.setToggleLabel('Mulai lagi');
  };

  widget.onToggle(() => {
    if (loopActive) stop();
    else start();
  });

  window.__shopeeOrders = { sync, scrapeOrders, findTerapkanButton, waitForRefreshComplete, start, stop };

  start();

  return window.__shopeeOrders;
})();
