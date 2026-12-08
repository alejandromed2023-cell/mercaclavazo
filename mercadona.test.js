import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import {
  createInitialState,
  addItem,
  updateItemQty,
  updateItemPrice,
  getTopQuickSuggestions,
  exportStateAsJson,
  toggleItem,
  removeItem,
  clearBought,
  uncheckAll,
  getStats,
  formatListAsText,
} from '../public/js/store.js';
import { createServer } from '../server.js';

test('Store: añadir, tachar, desmarcar, limpiar y estadísticas', () => {
  let state = createInitialState();
  state = addItem(state, { name: 'Leche', qty: 2, unit: 'L', category: 'Lácteos', price: 1.0 });
  state = addItem(state, { name: 'Pan', qty: 1, unit: 'ud', category: 'Panadería', price: 0.8 });

  assert.equal(state.items.length, 2);
  let stats = getStats(state);
  assert.equal(stats.pendingCount, 2);
  assert.equal(stats.boughtCount, 0);
  assert.equal(stats.estimatedTotal, 2.8);

  const panId = state.items[0].id;
  state = toggleItem(state, panId);
  stats = getStats(state);
  assert.equal(stats.boughtCount, 1);
  assert.equal(stats.progress, 50);

  const txt = formatListAsText(state);
  assert.match(txt, /Mercaclavazo/);
  assert.match(txt, /\[ \] Leche/);
  assert.match(txt, /\[x\] Pan/);

  state = clearBought(state);
  assert.equal(state.items.length, 1);

  state = toggleItem(state, state.items[0].id);
  state = uncheckAll(state);
  assert.equal(state.items[0].bought, false);

  state = removeItem(state, state.items[0].id);
  assert.equal(state.items.length, 0);
});

test('Store: unidades (+/-), edición de precio y catálogo de precios', () => {
  let state = createInitialState();
  state = addItem(state, { name: 'Leche entera', qty: 1, unit: 'L', category: 'Lácteos', price: 0.95 });
  const id = state.items[0].id;

  state = updateItemQty(state, id, 2);
  assert.equal(state.items[0].qty, 3);

  state = updateItemQty(state, id, -10);
  assert.equal(state.items[0].qty, 1);

  state = updateItemPrice(state, id, 1.15);
  assert.equal(state.items[0].price, 1.15);
  assert.equal(state.priceCatalog['leche entera'], 1.15);

  state = toggleItem(state, id);
  const stats = getStats(state);
  assert.equal(stats.boughtTotal, 1.15);
  assert.equal(stats.pendingTotal, 0);

  // Añadir de nuevo sin precio debe recuperar el precio guardado
  state = addItem(state, { name: 'Leche entera', qty: 2, unit: 'L', category: 'Otros' });
  assert.equal(state.items[0].price, 1.15);

  const top = getTopQuickSuggestions(state, 3);
  assert.equal(top[0].name, 'Leche entera');
  assert.equal(top[0].count, 2);

  const exported = exportStateAsJson(state);
  assert.ok(exported.categorizedItems['Lácteos'].length >= 1);
});

test('Server: sirve index.html y persiste /api/state', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mercadona-test-'));
  const stateFile = path.join(tmpDir, 'state.json');
  const publicDir = path.resolve('public');
  const server = createServer(publicDir, stateFile);

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /Mercaclavazo/);

    const putRes = await fetch(`${baseUrl}/api/state`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [{ id: '1', name: 'Manzanas', qty: 3, unit: 'ud', bought: false }] }),
    });
    assert.equal(putRes.status, 200);

    const getRes = await fetch(`${baseUrl}/api/state`);
    const data = await getRes.json();
    assert.equal(data.state.items.length, 1);
    assert.equal(data.state.items[0].name, 'Manzanas');
  } finally {
    server.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
