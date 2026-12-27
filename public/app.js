(() => {
  const state = {
    orders: [],
    updatedAt: null,
    filter: 'pending',
    query: '',
    loading: false,
    loaded: false,
    mutationInFlight: false,
  };

  let freshOrderIds = new Set();

  const refs = {
    syncMeta: document.getElementById('syncMeta'),
    refreshBtn: document.getElementById('refreshBtn'),
    testAlarmBtn: document.getElementById('testAlarmBtn'),
    filterButtons: Array.from(document.querySelectorAll('.filter')),
    filterCounts: {
      all: document.querySelector('[data-count="all"]'),
      pending: document.querySelector('[data-count="pending"]'),
      processed: document.querySelector('[data-count="processed"]'),
    },
    searchInput: document.getElementById('searchInput'),
    errorNotice: document.getElementById('errorNotice'),
    errorMessage: document.getElementById('errorMessage'),
    retryBtn: document.getElementById('retryBtn'),
    ordersSection: document.getElementById('ordersSection'),
    ordersPanel: document.getElementById('ordersPanel'),
    ordersList: document.getElementById('ordersList'),
    skeletonPanel: document.getElementById('skeletonPanel'),
    emptyState: document.getElementById('emptyState'),
    emptyTitle: document.getElementById('emptyTitle'),
    emptyText: document.getElementById('emptyText'),
    emptyAction: document.getElementById('emptyAction'),
    liveRegion: document.getElementById('liveRegion'),
    newOrderNotice: document.getElementById('newOrderNotice'),
    newOrderNoticeTitle: document.getElementById('newOrderNoticeTitle'),
    newOrderNoticeList: document.getElementById('newOrderNoticeList'),
    newOrderNoticeClose: document.getElementById('newOrderNoticeClose'),
    newOrderNoticeAction: document.getElementById('newOrderNoticeAction'),
    newOrderNoticeSound: document.getElementById('newOrderNoticeSound'),
    toast: document.getElementById('toast'),
    toastText: document.getElementById('toastText'),
    toastAction: document.getElementById('toastAction'),
  };

  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(attrs)) {
      if (value === null || value === undefined || value === false) continue;
      if (name === 'class') node.className = value;
      else node.setAttribute(name, value === true ? '' : String(value));
    }
    for (const child of children.flat()) {
      if (child === null || child === undefined || child === false) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  };

  const checkIcon = () => {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('class', 'badge__icon');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('fill', 'none');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', 'M3.2 8.4 6.4 11.6 12.8 4.8');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.8');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    svg.append(path);
    return svg;
  };

  const orderKey = (order) => String(order.orderId || order.orderSn || '');

  const safeImageSrc = (src) => {
    if (typeof src !== 'string') return null;
    if (/^https?:\/\//i.test(src) || /^data:image\//i.test(src)) return src;
    return null;
  };

  const safeExternalUrl = (url) => (typeof url === 'string' && /^https?:\/\//i.test(url) ? url : null);

  const formatDateTime = (iso) => {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  };

  const buildThumb = (src, fallbackText, variant) => {
    const safeSrc = safeImageSrc(src);
    const initial = (fallbackText || '?').trim().charAt(0).toUpperCase() || '?';
    const img = el('img', {
      class: 'thumb__img',
      src: safeSrc,
      alt: '',
      loading: 'lazy',
      decoding: 'async',
      hidden: !safeSrc,
    });
    const fallback = el('span', {
      class: 'thumb__fallback',
      'aria-hidden': 'true',
      hidden: Boolean(safeSrc),
    }, initial);
    const thumb = el('span', { class: `thumb thumb--${variant}` }, img, fallback);
    img.addEventListener('error', () => {
      img.hidden = true;
      fallback.hidden = false;
    });
    return thumb;
  };

  const buildItem = (item) => {
    const meta = el('p', { class: 'item__meta' });
    if (item.variation) meta.append(`Variasi: ${item.variation}`);
    if (item.variation && item.quantity) meta.append(' · ');
    if (item.quantity) meta.append(el('span', { class: 'item__qty' }, item.quantity));

    return el('div', { class: 'item' },
      buildThumb(item.image, item.name, 'item'),
      el('div', { class: 'item__body' },
        el('p', { class: 'item__name' }, item.name || 'Tanpa nama produk'),
        meta.childNodes.length ? meta : null,
      ),
    );
  };

  const buildOrderRow = (order) => {
    const key = orderKey(order);
    const headingId = `order-title-${key.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
    const done = Boolean(order.processed);
    const buyer = order.buyer || {};
    const fulfillment = order.fulfillment || {};
    const items = Array.isArray(order.items) ? order.items : [];
    const trackingNumbers = Array.isArray(fulfillment.trackingNumbers) ? fulfillment.trackingNumbers : [];

    const identity = el('div', { class: 'order__cell order__identity' },
      el('h2', { class: 'order__sn', id: headingId },
        'No. Pesanan ',
        el('span', { class: 'mono order__sn-value' }, order.orderSn || '-'),
      ),
      el('div', { class: 'order__buyer' },
        buildThumb(buyer.avatar, buyer.username, 'avatar'),
        el('span', { class: 'order__buyer-name' }, buyer.username || 'Pembeli tidak diketahui'),
      ),
    );

    const metaRow = el('div', { class: 'order__meta' });
    if (freshOrderIds.has(key)) metaRow.append(el('span', { class: 'badge badge--new' }, 'Baru'));
    if (order.shortCode) metaRow.append(el('span', { class: 'chip' }, order.shortCode));
    const orderUrl = safeExternalUrl(order.orderUrl);
    if (orderUrl) {
      metaRow.append(el('a', {
        class: 'order__link',
        href: orderUrl,
        target: '_blank',
        rel: 'noopener noreferrer',
      }, 'Buka di Shopee'));
    }
    if (metaRow.childNodes.length) identity.append(metaRow);

    const products = el('div', { class: 'order__cell order__items', 'data-label': 'Produk' },
      items.length ? items.map(buildItem) : el('p', { class: 'muted' }, 'Produk tidak tersedia'),
    );

    const payment = el('div', { class: 'order__cell order__payment', 'data-label': 'Pembayaran' },
      el('p', { class: 'order__price' }, order.totalPrice || '-'),
      order.paymentMethod ? el('p', { class: 'order__payment-method' }, order.paymentMethod) : null,
    );

    const status = el('div', { class: 'order__cell order__status', 'data-label': 'Status' },
      order.status ? el('span', { class: 'chip' }, order.status) : null,
      order.statusDescription ? el('p', { class: 'order__status-desc' }, order.statusDescription) : null,
    );

    const fulfillmentCell = el('div', { class: 'order__cell order__fulfillment', 'data-label': 'Pengiriman' });
    if (fulfillment.channelName) {
      fulfillmentCell.append(el('p', { class: 'order__channel' }, fulfillment.channelName));
    }
    if (fulfillment.channelDetail) {
      fulfillmentCell.append(el('p', { class: 'order__channel-detail' }, fulfillment.channelDetail));
    }
    if (fulfillment.shipOutMode) {
      fulfillmentCell.append(el('p', { class: 'order__ship-mode' }, fulfillment.shipOutMode));
    }
    if (trackingNumbers.length) {
      fulfillmentCell.append(el('p', { class: 'order__tracking mono' }, trackingNumbers.join(' · ')));
    }

    const action = el('div', { class: 'order__cell order__action' });
    if (done) {
      action.append(
        el('span', { class: 'badge badge--done' }, checkIcon(), 'Sudah diproses'),
        order.processedAt ? el('p', { class: 'order__processed-at' }, formatDateTime(order.processedAt)) : null,
        el('button', {
          class: 'btn btn--ghost btn--small',
          type: 'button',
          'data-action': 'unmark',
          'data-order-key': key,
        }, 'Batalkan'),
      );
    } else {
      action.append(
        el('button', {
          class: 'btn btn--primary btn--small',
          type: 'button',
          'data-action': 'mark',
          'data-order-key': key,
        }, 'Tandai sudah diproses'),
      );
    }

    return el('li', { class: 'order-item' },
      el('article', {
        class: `order${done ? ' is-done' : ''}`,
        'data-order-key': key,
        'aria-labelledby': headingId,
      }, identity, products, payment, status, fulfillmentCell, action),
    );
  };

  const searchableText = (order) => {
    const fulfillment = order.fulfillment || {};
    const parts = [
      order.orderId,
      order.orderSn,
      order.shortCode,
      order.totalPrice,
      order.paymentMethod,
      order.status,
      order.statusDescription,
      order.buyer && order.buyer.username,
      fulfillment.channelName,
      fulfillment.channelDetail,
      fulfillment.shipOutMode,
      ...(Array.isArray(fulfillment.trackingNumbers) ? fulfillment.trackingNumbers : []),
      ...(Array.isArray(order.items)
        ? order.items.flatMap((item) => [item.name, item.variation, item.quantity])
        : []),
    ];
    return parts.filter(Boolean).join(' ').toLowerCase();
  };

  const orderAddedTime = (order) => {
    const stamp = order.addedAt || order.syncedAt || order.scrapedAt || '';
    return Date.parse(stamp) || 0;
  };

  const visibleOrders = () => {
    const query = state.query.trim().toLowerCase();
    return state.orders
      .map((order, index) => ({ order, index }))
      .filter(({ order }) => {
        if (state.filter === 'pending' && order.processed) return false;
        if (state.filter === 'processed' && !order.processed) return false;
        if (query && !searchableText(order).includes(query)) return false;
        return true;
      })
      .sort((a, b) => {
        if (Boolean(a.order.processed) !== Boolean(b.order.processed)) {
          return a.order.processed ? 1 : -1;
        }
        const aTime = orderAddedTime(a.order);
        const bTime = orderAddedTime(b.order);
        if (aTime !== bTime) return bTime - aTime;
        return a.index - b.index;
      })
      .map(({ order }) => order);
  };

  const updateCounts = () => {
    const total = state.orders.length;
    const pending = state.orders.filter((order) => !order.processed).length;
    refs.filterCounts.all.textContent = String(total);
    refs.filterCounts.pending.textContent = String(pending);
    refs.filterCounts.processed.textContent = String(total - pending);
  };

  const updateSyncMeta = () => {
    if (state.loading) {
      refs.syncMeta.textContent = 'Memuat data…';
      return;
    }
    if (state.updatedAt) {
      refs.syncMeta.textContent = `Terakhir sinkron ${formatDateTime(state.updatedAt)}`;
      return;
    }
    refs.syncMeta.textContent = state.loaded ? 'Belum ada data disinkronkan' : 'Belum terhubung ke server';
  };

  const setEmptyState = ({ title, text, actionLabel, onAction }) => {
    refs.emptyTitle.textContent = title;
    refs.emptyText.textContent = text;
    refs.emptyAction.textContent = actionLabel;
    refs.emptyAction.onclick = onAction;
    refs.emptyState.hidden = false;
  };

  const showAllOrders = () => {
    state.filter = 'all';
    state.query = '';
    refs.searchInput.value = '';
    refs.filterButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.filter === 'all'));
    });
    render();
    refs.searchInput.focus();
  };

  const render = (options = {}) => {
    updateCounts();
    updateSyncMeta();
    refs.ordersSection.setAttribute('aria-busy', String(state.loading));

    if (state.loading && !state.loaded) {
      refs.skeletonPanel.hidden = false;
      refs.ordersPanel.hidden = true;
      refs.emptyState.hidden = true;
      return;
    }

    if (!state.loaded) {
      refs.skeletonPanel.hidden = true;
      refs.ordersPanel.hidden = true;
      refs.emptyState.hidden = true;
      return;
    }

    refs.skeletonPanel.hidden = true;

    if (state.orders.length === 0) {
      refs.ordersPanel.hidden = true;
      setEmptyState({
        title: 'Belum ada pesanan',
        text: 'Jalankan skrip scrape-orders.js di halaman Pesanan Instant Shopee, lalu tekan Muat ulang di dashboard ini.',
        actionLabel: 'Muat ulang',
        onAction: loadOrders,
      });
      return;
    }

    const orders = visibleOrders();
    if (orders.length === 0) {
      refs.ordersPanel.hidden = true;
      const query = state.query.trim();
      if (query) {
        setEmptyState({
          title: 'Tidak ada pesanan yang cocok',
          text: 'Ubah kata kunci pencarian atau filter status untuk melihat pesanan lain.',
          actionLabel: 'Lihat semua pesanan',
          onAction: showAllOrders,
        });
      } else if (state.filter === 'pending') {
        setEmptyState({
          title: 'Tidak ada pesanan belum diproses',
          text: 'Semua pesanan sudah ditandai diproses. Buka tab Sudah diproses atau Semua untuk melihatnya.',
          actionLabel: 'Lihat semua pesanan',
          onAction: showAllOrders,
        });
      } else {
        setEmptyState({
          title: 'Tidak ada pesanan sudah diproses',
          text: 'Belum ada pesanan yang ditandai diproses. Buka tab Belum diproses untuk menandai pesanan.',
          actionLabel: 'Lihat semua pesanan',
          onAction: showAllOrders,
        });
      }
      return;
    }

    refs.emptyState.hidden = true;
    refs.ordersPanel.hidden = false;
    refs.ordersList.replaceChildren(...orders.map(buildOrderRow));

    if (options.focusKey) {
      const selector = `[data-order-key="${CSS.escape(options.focusKey)}"] button[data-action]`;
      const target = refs.ordersList.querySelector(selector)
        || refs.ordersList.querySelector('button[data-action]')
        || refs.filterButtons.find((button) => button.getAttribute('aria-pressed') === 'true');
      if (target) target.focus();
    }
  };

  let toastTimer = null;
  let toastActionHandler = null;

  const hideToast = () => {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    refs.toast.classList.remove('is-visible');
    toastActionHandler = null;
    refs.toastAction.hidden = true;
    refs.toastAction.onclick = null;
  };

  const showToast = ({ text, actionLabel, onAction, tone = 'info', duration = 9000 }) => {
    if (toastTimer) clearTimeout(toastTimer);
    refs.toastText.textContent = text;
    refs.toast.classList.toggle('toast--error', tone === 'error');

    if (actionLabel && onAction) {
      refs.toastAction.hidden = false;
      refs.toastAction.textContent = actionLabel;
      toastActionHandler = onAction;
      refs.toastAction.onclick = () => {
        const handler = toastActionHandler;
        hideToast();
        if (handler) handler();
      };
    } else {
      refs.toastAction.hidden = true;
      refs.toastAction.onclick = null;
      toastActionHandler = null;
    }

    refs.toast.classList.add('is-visible');
    toastTimer = setTimeout(hideToast, duration);
  };

  const showError = (message) => {
    refs.errorMessage.textContent = message;
    refs.errorNotice.hidden = false;
  };

  const hideError = () => {
    refs.errorNotice.hidden = true;
  };

  const loadOrders = async () => {
    if (state.loading) return;
    state.loading = true;
    hideError();
    refs.refreshBtn.disabled = true;
    refs.refreshBtn.setAttribute('aria-busy', 'true');
    refs.liveRegion.textContent = 'Memuat data pesanan';
    render();

    try {
      const response = await fetch('/api/orders', { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`Server merespons ${response.status}`);
      const body = await response.json();
      state.orders = Array.isArray(body.orders) ? body.orders : [];
      state.updatedAt = body.updatedAt || null;
      state.loaded = true;
      knownOrderIds = new Set(state.orders.map(orderKey));
      refs.liveRegion.textContent = `Data ${state.orders.length} pesanan dimuat`;
    } catch (error) {
      showError('Gagal memuat data dari server. Pastikan server berjalan, lalu coba lagi.');
    } finally {
      state.loading = false;
      refs.refreshBtn.disabled = false;
      refs.refreshBtn.removeAttribute('aria-busy');
      render();
      schedulePoll();
    }
  };

  const undoProcessed = async (key) => {
    if (state.mutationInFlight) return;
    const order = state.orders.find((item) => orderKey(item) === key);
    if (!order) return;
    await toggleProcessed(order, false, null);
  };

  const toggleProcessed = async (order, processed, button) => {
    if (state.mutationInFlight) return;
    state.mutationInFlight = true;
    const key = orderKey(order);
    const originalLabel = button ? button.textContent : '';
    if (button) {
      button.disabled = true;
      button.textContent = processed ? 'Menyimpan…' : 'Membatalkan…';
    }

    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(order.orderId || order.orderSn)}/processed`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ processed }),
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

      const body = await response.json();
      const index = state.orders.findIndex((item) => orderKey(item) === key);
      if (index >= 0) state.orders[index] = body.order;
      if (body.updatedAt) state.updatedAt = body.updatedAt;

      render({ focusKey: key });

      if (processed) {
        showToast({
          text: `Pesanan ${order.orderSn || key} ditandai sudah diproses.`,
          actionLabel: 'Batalkan',
          onAction: () => undoProcessed(key),
        });
      } else {
        showToast({ text: `Tanda proses pesanan ${order.orderSn || key} dibatalkan.` });
      }
    } catch (error) {
      if (button) {
        button.disabled = false;
        button.textContent = originalLabel;
      }
      showToast({
        text: `Gagal memperbarui pesanan ${order.orderSn || key}. Coba lagi.`,
        tone: 'error',
      });
    } finally {
      state.mutationInFlight = false;
    }
  };

  const POLL_INTERVAL_MS = 60000 / 2;
  let pollTimer = null;
  let knownOrderIds = null;

  const schedulePoll = (delay = POLL_INTERVAL_MS) => {
    if (pollTimer) clearTimeout(pollTimer);
    pollTimer = setTimeout(pollOrders, delay);
  };

  const alarmAudio = new Audio('/pesanan-baru.wav');
  alarmAudio.preload = 'auto';
  const pendingReminderAudio = new Audio('/segera-siapkan.wav');
  pendingReminderAudio.preload = 'auto';

  const playAlarm = () => {
    try {
      pendingReminderAudio.pause();
      pendingReminderAudio.currentTime = 0;
      alarmAudio.pause();
      alarmAudio.currentTime = 0;
      alarmAudio.muted = false;
      const attempt = alarmAudio.play();
      if (attempt && typeof attempt.then === 'function') {
        return attempt.then(() => true).catch(() => false);
      }
      return Promise.resolve(true);
    } catch (error) {
      return Promise.resolve(false);
    }
  };

  const playPendingReminder = () => {
    try {
      if (!alarmAudio.paused) return;
      pendingReminderAudio.pause();
      pendingReminderAudio.currentTime = 0;
      pendingReminderAudio.muted = false;
      const attempt = pendingReminderAudio.play();
      if (attempt && typeof attempt.catch === 'function') {
        attempt.catch(() => {});
      }
    } catch (error) {}
  };

  const testAlarm = () => {
    playAlarm().then((played) => {
      if (played) {
        refs.newOrderNoticeSound.hidden = true;
        showToast({ text: 'Suara alarm berbunyi saat ada pesanan baru.', duration: 6000 });
      } else {
        showToast({ text: 'Browser memblokir suara. Klik lagi atau izinkan suara untuk situs ini.', tone: 'error' });
      }
    });
  };

  const unlockAudioOnGesture = () => {
    const unlock = (audio) => {
      audio.muted = true;
      const attempt = audio.play();
      if (attempt && typeof attempt.then === 'function') {
        attempt.then(() => {
          audio.pause();
          audio.currentTime = 0;
          audio.muted = false;
        }).catch(() => {
          audio.muted = false;
        });
      } else {
        audio.muted = false;
      }
    };
    unlock(alarmAudio);
    unlock(pendingReminderAudio);
  };

  document.addEventListener('pointerdown', unlockAudioOnGesture, { once: true });
  document.addEventListener('keydown', unlockAudioOnGesture, { once: true });

  const BASE_TITLE = document.title;
  let notifiedNewOrders = [];

  const updateDocumentTitle = () => {
    document.title = notifiedNewOrders.length
      ? `(${notifiedNewOrders.length}) Pesanan baru · ${BASE_TITLE}`
      : BASE_TITLE;
  };

  const hideNewOrderNotice = () => {
    notifiedNewOrders = [];
    refs.newOrderNotice.hidden = true;
    refs.newOrderNoticeSound.hidden = true;
    document.title = BASE_TITLE;
    if (freshOrderIds.size) {
      freshOrderIds = new Set();
      render();
    }
  };

  const renderNewOrderNotice = () => {
    const count = notifiedNewOrders.length;
    refs.newOrderNoticeTitle.textContent = count === 1
      ? 'Pesanan baru masuk'
      : `${count} pesanan baru masuk`;

    const items = notifiedNewOrders.slice(0, 4).map((order) => el('li', { class: 'new-order-notice__item' },
      el('div', { class: 'new-order-notice__info' },
        el('span', { class: 'new-order-notice__buyer' }, (order.buyer && order.buyer.username) || 'Pembeli'),
        el('span', { class: 'new-order-notice__sn mono' }, order.orderSn || orderKey(order)),
      ),
      el('span', { class: 'new-order-notice__price' }, order.totalPrice || ''),
    ));
    if (count > 4) {
      items.push(el('li', { class: 'new-order-notice__more' }, `dan ${count - 4} pesanan lainnya`));
    }

    refs.newOrderNoticeList.replaceChildren(...items);
    refs.newOrderNotice.hidden = false;
    updateDocumentTitle();
  };

  const viewNewOrders = () => {
    hideNewOrderNotice();
    state.filter = 'pending';
    state.query = '';
    refs.searchInput.value = '';
    refs.filterButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.filter === 'pending'));
    });
    render();
    window.scrollTo(0, 0);
    const pendingButton = refs.filterButtons.find((button) => button.dataset.filter === 'pending');
    if (pendingButton) pendingButton.focus();
  };

  const notifyNewOrders = (newOrders) => {
    const notifiedKeys = new Set(notifiedNewOrders.map(orderKey));
    for (const order of newOrders) {
      const key = orderKey(order);
      if (!notifiedKeys.has(key)) {
        notifiedNewOrders.push(order);
        notifiedKeys.add(key);
      }
    }
    renderNewOrderNotice();

    const names = newOrders
      .map((order) => (order.buyer && order.buyer.username) || order.orderSn)
      .filter(Boolean);
    refs.liveRegion.textContent = newOrders.length === 1
      ? `Pesanan baru masuk dari ${names[0] || 'pembeli'}.`
      : `${newOrders.length} pesanan baru masuk.`;

    playAlarm().then((played) => {
      if (!played) refs.newOrderNoticeSound.hidden = false;
    });
  };

  const pollOrders = async () => {
    if (pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }

    if (state.loading || state.mutationInFlight) {
      schedulePoll(5000);
      return;
    }

    try {
      const response = await fetch('/api/orders', {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(`Server merespons ${response.status}`);
      const body = await response.json();
      const orders = Array.isArray(body.orders) ? body.orders : [];

      const previousIds = knownOrderIds;
      const newOrders = previousIds
        ? orders.filter((order) => !previousIds.has(orderKey(order)))
        : [];
      knownOrderIds = new Set(orders.map(orderKey));

      const nextUpdatedAt = body.updatedAt || null;
      const changed = !state.loaded
        || state.updatedAt !== nextUpdatedAt
        || state.orders.length !== orders.length;

      state.orders = orders;
      state.updatedAt = nextUpdatedAt;
      state.loaded = true;
      hideError();

      for (const order of newOrders) freshOrderIds.add(orderKey(order));

      if (changed || newOrders.length) render();

      if (newOrders.length) {
        notifyNewOrders(newOrders);
      }
    } catch (error) {
      console.warn('Polling pesanan gagal:', error);
      showError('Gagal memuat data dari server. Pastikan server berjalan, lalu coba lagi.');
    } finally {
      schedulePoll(POLL_INTERVAL_MS);
    }
  };

  const PENDING_REMINDER_INTERVAL_MS = 20000;

  setInterval(() => {
    if (!state.loaded) return;
    if (!state.orders.some((order) => !order.processed)) return;
    playPendingReminder();
  }, PENDING_REMINDER_INTERVAL_MS);

  refs.filterButtons.forEach((button) => {
    button.addEventListener('click', () => {
      state.filter = button.dataset.filter;
      refs.filterButtons.forEach((item) => {
        item.setAttribute('aria-pressed', String(item === button));
      });
      render();
    });
  });

  refs.searchInput.addEventListener('input', () => {
    state.query = refs.searchInput.value;
    render();
  });

  refs.ordersList.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const key = button.getAttribute('data-order-key');
    const order = state.orders.find((item) => orderKey(item) === key);
    if (!order) return;
    const action = button.getAttribute('data-action');
    if (action === 'mark') toggleProcessed(order, true, button);
    else if (action === 'unmark') toggleProcessed(order, false, button);
  });

  refs.refreshBtn.addEventListener('click', loadOrders);
  refs.retryBtn.addEventListener('click', loadOrders);
  refs.testAlarmBtn.addEventListener('click', testAlarm);
  refs.newOrderNoticeClose.addEventListener('click', hideNewOrderNotice);
  refs.newOrderNoticeAction.addEventListener('click', viewNewOrders);
  refs.newOrderNoticeSound.addEventListener('click', testAlarm);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') pollOrders();
  });

  loadOrders();
})();
