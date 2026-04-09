// Pinterest Pin Saver — Content Script
(function () {
  'use strict';

  if (document.getElementById('pin-saver-panel')) return;

  // --- Storage ---
  const STORAGE_KEY = 'pin_saver_data';

  function loadPins() {
    return new Promise((resolve) => {
      chrome.storage.local.get(STORAGE_KEY, (data) => resolve(data[STORAGE_KEY] || []));
    });
  }

  function savePins(pins) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [STORAGE_KEY]: pins }, resolve);
    });
  }

  // --- Detect current pin ---
  function getCurrentPinInfo() {
    const url = window.location.href;
    const pinMatch = url.match(/\/pin\/(\d+)/);
    const pinId = pinMatch ? pinMatch[1] : null;
    return { url, pinId };
  }

  // --- Models config ---
  const MODELS = [
    { id: 'lucia', label: 'Lucia', color: '#e91e63' },
    { id: 'paula', label: 'Paula', color: '#9c27b0' },
    { id: 'todas', label: 'Todas', color: '#2196f3' },
  ];

  // --- Build panel ---
  const panel = document.createElement('div');
  panel.id = 'pin-saver-panel';
  panel.innerHTML = `
    <button class="ps-toggle" title="Toggle panel">📌</button>
    <div class="ps-header">
      <h2>Pin Saver</h2>
      <span class="ps-count" id="ps-count">0</span>
    </div>
    <div class="ps-pin-info">
      <div class="ps-pin-url" id="ps-pin-url">Navega a un pin...</div>
    </div>
    <div class="ps-quick-actions">
      ${MODELS.map((m) => `
        <button class="ps-model-btn" id="ps-btn-${m.id}" style="border-color:${m.color}" data-model="${m.id}">
          <span class="ps-btn-label">${m.label}</span>
        </button>
      `).join('')}
    </div>
    <div class="ps-list" id="ps-list">
      <div class="ps-list-header">Historial</div>
    </div>
  `;
  document.body.appendChild(panel);

  // --- Elements ---
  const toggle = panel.querySelector('.ps-toggle');
  const pinUrlEl = document.getElementById('ps-pin-url');
  const countEl = document.getElementById('ps-count');
  const listEl = document.getElementById('ps-list');

  // --- Prevent scroll leaking to Pinterest ---
  panel.addEventListener('wheel', (e) => e.stopPropagation(), { passive: false });

  // --- Toggle ---
  let collapsed = false;
  document.body.classList.add('ps-panel-open');

  toggle.addEventListener('click', () => {
    collapsed = !collapsed;
    panel.classList.toggle('collapsed', collapsed);
    document.body.classList.toggle('ps-panel-open', !collapsed);
    document.body.classList.toggle('ps-panel-collapsed', collapsed);
  });

  // --- Save pin ---
  async function savePin(modelId) {
    const info = getCurrentPinInfo();
    if (!info.pinId) return;

    const entry = {
      id: Date.now().toString(),
      model: modelId,
      url: info.url,
      pinId: info.pinId,
      timestamp: new Date().toISOString(),
    };

    const pins = await loadPins();
    pins.unshift(entry);
    await savePins(pins);
    renderList();
    return entry;
  }

  // --- Flash animation ---
  function flashButton(btn) {
    btn.classList.add('ps-btn-flash');
    setTimeout(() => btn.classList.remove('ps-btn-flash'), 600);
  }

  // --- Model button handlers ---
  MODELS.forEach((m) => {
    const btn = document.getElementById(`ps-btn-${m.id}`);
    btn.addEventListener('click', async () => {
      const info = getCurrentPinInfo();
      if (!info.pinId) {
        flashButton(btn);
        return;
      }
      await savePin(m.id);
      flashButton(btn);
    });
  });

  // --- Delete ---
  async function doDelete(id) {
    let pins = await loadPins();
    pins = pins.filter((p) => p.id !== id);
    await savePins(pins);
    renderList();
  }

  // --- Render list ---
  async function renderList() {
    const pins = await loadPins();
    countEl.textContent = pins.length;

    const modelMap = {};
    MODELS.forEach((m) => (modelMap[m.id] = m));

    const cards = pins.map((p) => {
      const time = new Date(p.timestamp).toLocaleDateString('es-ES', {
        day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
      });
      const model = modelMap[p.model] || { label: p.model, color: '#888' };
      return `
        <div class="ps-card" data-id="${p.id}">
          <button class="ps-card-delete" data-id="${p.id}">x</button>
          <div class="ps-card-header">
            <span class="ps-tag" style="background:${model.color}">${model.label}</span>
          </div>
          <a class="ps-card-link" href="${p.url}" target="_blank">Pin: ${p.pinId}</a>
          <div class="ps-card-meta">${time}</div>
        </div>
      `;
    }).join('');

    listEl.innerHTML = `<div class="ps-list-header">Historial (${pins.length})</div>${cards}`;

    listEl.querySelectorAll('.ps-card-delete').forEach((btn) => {
      btn.addEventListener('click', () => doDelete(btn.dataset.id));
    });
  }

  // --- Update pin info ---
  function updatePinInfo() {
    const info = getCurrentPinInfo();
    if (info.pinId) {
      pinUrlEl.textContent = `Pin: ${info.pinId}`;
      pinUrlEl.classList.add('ps-pin-active');
    } else {
      pinUrlEl.textContent = 'Navega a un pin...';
      pinUrlEl.classList.remove('ps-pin-active');
    }
  }

  // --- Poll for URL changes (Pinterest SPA) ---
  let lastUrl = '';
  setInterval(() => {
    const currentUrl = window.location.href;
    if (currentUrl !== lastUrl) {
      lastUrl = currentUrl;
      updatePinInfo();
    }
  }, 400);

  // --- Init ---
  updatePinInfo();
  renderList();

  console.log('[Pin Saver] Panel loaded');
})();
