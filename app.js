import {
  createInitialState,
  addItem,
  updateItemQty,
  updateItemPrice,
  normalizeProductName,
  getTopQuickSuggestions,
  exportStateAsJson,
  toggleItem,
  removeItem,
  clearBought,
  uncheckAll,
  getStats,
  formatListAsText,
} from './store.js';

const STORAGE_KEY = 'mercadona_state_v1';
const CLIENT_ID = `cli_${Math.random().toString(36).slice(2, 10)}`;

let state = loadLocalState();
let currentFilter = 'all';
let searchQuery = '';

const el = {
  syncStatus: document.getElementById('sync-status'),
  statPending: document.getElementById('stat-pending'),
  statBought: document.getElementById('stat-bought'),
  statBoughtTotal: document.getElementById('stat-bought-total'),
  statTotal: document.getElementById('stat-total'),
  progressFill: document.getElementById('progress-fill'),
  progressText: document.getElementById('progress-text'),
  addForm: document.getElementById('add-form'),
  inputName: document.getElementById('input-name'),
  inputQty: document.getElementById('input-qty'),
  inputUnit: document.getElementById('input-unit'),
  inputPrice: document.getElementById('input-price'),
  quickAdds: document.getElementById('quick-adds'),
  inputSearch: document.getElementById('input-search'),
  filterTabs: document.querySelectorAll('.tab'),
  btnClearBought: document.getElementById('btn-clear-bought'),
  btnUncheckAll: document.getElementById('btn-uncheck-all'),
  listContainer: document.getElementById('list-container'),
  btnDownloadTxt: document.getElementById('btn-download-txt'),
  btnDownloadJson: document.getElementById('btn-download-json'),
  btnShare: document.getElementById('btn-share'),
  shareModal: document.getElementById('share-modal'),
  btnCloseShare: document.getElementById('btn-close-share'),
  sharePreview: document.getElementById('share-preview'),
  btnCopyText: document.getElementById('btn-copy-text'),
  btnWhatsapp: document.getElementById('btn-whatsapp'),
  btnNativeShare: document.getElementById('btn-native-share'),
  toast: document.getElementById('toast'),
  appShell: document.querySelector('.app-shell'),
  mobileNavBtns: document.querySelectorAll('.mobile-nav-btn'),
};

function loadLocalState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.items)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return createInitialState();
}

function saveLocalState(nextState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
  } catch {
    // ignore storage errors
  }
}

async function syncToServer(nextState) {
  try {
    await fetch('/api/state', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Id': CLIENT_ID,
      },
      body: JSON.stringify(nextState),
    });
  } catch {
    el.syncStatus.textContent = 'Modo sin conexión (guardado local)';
  }
}

function commitState(nextState) {
  state = nextState;
  saveLocalState(state);
  render();
  syncToServer(state);
}

function showToast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.toast.classList.add('hidden'), 2400);
}

function renderQuickSuggestions() {
  const suggestions = getTopQuickSuggestions(state, 8);
  el.quickAdds.innerHTML = '<span class="quick-label">Rápido:</span>';
  for (const sug of suggestions) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'quick-chip';
    btn.textContent = `+ ${sug.name}`;
    btn.addEventListener('click', () => {
      commitState(addItem(state, sug));
      showToast(`Añadido: ${sug.name}`);
    });
    el.quickAdds.appendChild(btn);
  }
}

function render() {
  renderQuickSuggestions();
  const stats = getStats(state);
  el.statPending.textContent = String(stats.pendingCount);
  el.statBought.textContent = String(stats.boughtCount);
  if (el.statBoughtTotal) {
    el.statBoughtTotal.textContent = `${stats.boughtTotal.toFixed(2).replace('.', ',')} €`;
  }
  el.statTotal.textContent = `${stats.estimatedTotal.toFixed(2).replace('.', ',')} €`;
  el.progressFill.style.width = `${stats.progress}%`;
  el.progressText.textContent = `${stats.progress}%`;

  const query = searchQuery.trim().toLowerCase();
  const filtered = state.items.filter((item) => {
    if (currentFilter === 'pending' && item.bought) return false;
    if (currentFilter === 'bought' && !item.bought) return false;
    if (query && !item.name.toLowerCase().includes(query) && !item.category.toLowerCase().includes(query)) {
      return false;
    }
    return true;
  });

  el.listContainer.innerHTML = '';

  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.innerHTML = state.items.length === 0
      ? '<p>Tu lista de <strong>Mercaclavazo</strong> está vacía. Añade tu primer producto arriba 🛒</p>'
      : '<p>No hay productos que coincidan con este filtro.</p>';
    el.listContainer.appendChild(empty);
    return;
  }

  const groupEl = document.createElement('section');
  groupEl.className = 'category-group';

  const ul = document.createElement('ul');
  ul.className = 'item-list';

  for (const item of filtered) {
      const li = document.createElement('li');
      li.className = `item-row ${item.bought ? 'bought' : ''}`;

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'item-check';
      checkbox.checked = item.bought;
      checkbox.setAttribute('aria-label', `Marcar ${item.name}`);
      checkbox.addEventListener('change', () => commitState(toggleItem(state, item.id)));

      const main = document.createElement('div');
      main.className = 'item-main';
      main.addEventListener('click', () => commitState(toggleItem(state, item.id)));

      const nameSpan = document.createElement('span');
      nameSpan.className = 'item-name';
      nameSpan.textContent = item.name;

      main.appendChild(nameSpan);

      const controls = document.createElement('div');
      controls.className = 'item-controls';

      const qtyStepper = document.createElement('div');
      qtyStepper.className = 'qty-stepper';

      const minusBtn = document.createElement('button');
      minusBtn.type = 'button';
      minusBtn.className = 'btn-qty';
      minusBtn.title = 'Quitar unidad';
      minusBtn.setAttribute('aria-label', `Quitar una unidad de ${item.name}`);
      minusBtn.textContent = '−';
      minusBtn.disabled = item.qty <= 1;
      minusBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        commitState(updateItemQty(state, item.id, -1));
      });

      const qtyVal = document.createElement('span');
      qtyVal.className = 'qty-value';
      qtyVal.textContent = `${item.qty} ${item.unit}`;

      const plusBtn = document.createElement('button');
      plusBtn.type = 'button';
      plusBtn.className = 'btn-qty';
      plusBtn.title = 'Añadir unidad';
      plusBtn.setAttribute('aria-label', `Añadir una unidad de ${item.name}`);
      plusBtn.textContent = '+';
      plusBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        commitState(updateItemQty(state, item.id, 1));
      });

      qtyStepper.appendChild(minusBtn);
      qtyStepper.appendChild(qtyVal);
      qtyStepper.appendChild(plusBtn);

      const priceWrap = document.createElement('label');
      priceWrap.className = 'item-price-edit';
      priceWrap.title = 'Precio por unidad (€)';
      priceWrap.addEventListener('click', (e) => e.stopPropagation());

      const priceInput = document.createElement('input');
      priceInput.type = 'number';
      priceInput.className = 'item-price-input';
      priceInput.min = '0';
      priceInput.step = '0.01';
      priceInput.inputMode = 'decimal';
      priceInput.placeholder = '€ ud.';
      priceInput.value = item.price != null ? String(item.price) : '';
      priceInput.setAttribute('aria-label', `Precio por unidad de ${item.name}`);
      priceInput.addEventListener('change', () => {
        commitState(updateItemPrice(state, item.id, priceInput.value));
      });

      const subtotalSpan = document.createElement('span');
      subtotalSpan.className = 'item-subtotal';
      subtotalSpan.textContent = item.price != null
        ? `${(item.price * item.qty).toFixed(2).replace('.', ',')} €`
        : '—';

      priceWrap.appendChild(priceInput);
      priceWrap.appendChild(subtotalSpan);

      controls.appendChild(qtyStepper);
      controls.appendChild(priceWrap);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-delete';
      delBtn.title = 'Eliminar producto';
      delBtn.setAttribute('aria-label', `Eliminar ${item.name}`);
      delBtn.textContent = '🗑️';
      delBtn.addEventListener('click', () => {
        commitState(removeItem(state, item.id));
        showToast(`Eliminado: ${item.name}`);
      });

      li.appendChild(checkbox);
      li.appendChild(main);
      li.appendChild(controls);
      li.appendChild(delBtn);
      ul.appendChild(li);
    }

  groupEl.appendChild(ul);
  el.listContainer.appendChild(groupEl);
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

el.inputName.addEventListener('input', () => {
  const catalog = state.priceCatalog || {};
  const knownPrice = catalog[normalizeProductName(el.inputName.value)];
  if (knownPrice != null && !el.inputPrice.value) {
    el.inputPrice.placeholder = `${knownPrice.toFixed(2)} € (guardado)`;
  } else {
    el.inputPrice.placeholder = '€ (opc.)';
  }
});

el.addForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const itemName = el.inputName.value.trim();
  const next = addItem(state, {
    name: itemName,
    qty: el.inputQty.value,
    unit: el.inputUnit.value,
    category: 'Otros',
    price: el.inputPrice.value,
  });
  commitState(next);
  el.inputName.value = '';
  el.inputQty.value = '1';
  el.inputPrice.value = '';
  el.inputName.focus();
  if (itemName) showToast(`Añadido: ${itemName}`);
});

function setMobileSection(section) {
  if (!el.appShell) return;
  el.appShell.dataset.mobileSection = section;
  el.mobileNavBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.section === section);
  });
}

setMobileSection('list');
el.mobileNavBtns.forEach((btn) => {
  btn.addEventListener('click', () => setMobileSection(btn.dataset.section));
});

el.inputSearch.addEventListener('input', (e) => {
  searchQuery = e.target.value;
  render();
});

el.filterTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    el.filterTabs.forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    currentFilter = tab.dataset.filter;
    render();
  });
});

el.btnClearBought.addEventListener('click', () => {
  commitState(clearBought(state));
  showToast('Productos tachados eliminados');
});

el.btnUncheckAll.addEventListener('click', () => {
  commitState(uncheckAll(state));
  showToast('Todos los productos desmarcados');
});

el.btnDownloadTxt.addEventListener('click', () => {
  const txt = formatListAsText(state);
  downloadFile('lista-mercadona.txt', txt, 'text/plain;charset=utf-8');
  showToast('Lista descargada (.txt)');
});

el.btnDownloadJson.addEventListener('click', () => {
  const exported = exportStateAsJson(state);
  downloadFile('lista-mercadona.json', JSON.stringify(exported, null, 2), 'application/json;charset=utf-8');
  showToast('Copia descargada (.json)');
});

el.btnShare.addEventListener('click', () => {
  const txt = formatListAsText(state);
  el.sharePreview.value = txt;
  el.btnWhatsapp.href = `https://wa.me/?text=${encodeURIComponent(txt)}`;
  el.shareModal.classList.remove('hidden');
});

el.btnCloseShare.addEventListener('click', () => {
  el.shareModal.classList.add('hidden');
});

el.shareModal.addEventListener('click', (e) => {
  if (e.target === el.shareModal) el.shareModal.classList.add('hidden');
});

el.btnCopyText.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(el.sharePreview.value);
    showToast('Lista copiada al portapapeles');
  } catch {
    el.sharePreview.select();
    document.execCommand('copy');
    showToast('Lista copiada');
  }
});

el.btnNativeShare.addEventListener('click', async () => {
  if (navigator.share) {
    try {
      await navigator.share({
        title: 'Lista de la compra - Mercaclavazo',
        text: el.sharePreview.value,
      });
    } catch {
      // user cancelled
    }
  } else {
    showToast('Tu navegador no soporta compartir nativo; usa Copiar o WhatsApp');
  }
});

async function initSync() {
  try {
    const res = await fetch('/api/state');
    if (res.ok) {
      const data = await res.json();
      if (data.state && Array.isArray(data.state.items)) {
        state = data.state;
        saveLocalState(state);
        render();
      }
    }
    const ev = new EventSource('/api/stream');
    ev.addEventListener('state', (msg) => {
      const payload = JSON.parse(msg.data);
      if (payload.sourceClientId !== CLIENT_ID && payload.state) {
        state = payload.state;
        saveLocalState(state);
        render();
      }
    });
    el.syncStatus.textContent = 'Sincronizado en tiempo real';
  } catch {
    el.syncStatus.textContent = 'Guardado local';
  }
}

renderQuickSuggestions();
render();
initSync();
