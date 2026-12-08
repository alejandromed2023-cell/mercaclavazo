export const QUICK_SUGGESTIONS = [
  { name: 'Leche entera', qty: 2, unit: 'L', category: 'Lácteos', price: 0.95 },
  { name: 'Pan de barra', qty: 1, unit: 'ud', category: 'Panadería', price: 0.75 },
  { name: 'Huevos L', qty: 1, unit: 'pack', category: 'Lácteos', price: 2.35 },
  { name: 'Plátanos', qty: 1, unit: 'kg', category: 'Frutería', price: 1.89 },
  { name: 'Pechuga de pollo', qty: 1, unit: 'kg', category: 'Carnicería', price: 6.5 },
  { name: 'Tomates', qty: 1, unit: 'kg', category: 'Frutería', price: 2.1 },
  { name: 'Aceite de oliva', qty: 1, unit: 'L', category: 'Despensa', price: 7.5 },
  { name: 'Papel higiénico', qty: 1, unit: 'pack', category: 'Limpieza', price: 4.2 },
];

export function normalizeProductName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function createInitialState() {
  return {
    items: [],
    priceCatalog: {},
    purchaseCounts: {},
    updatedAt: new Date().toISOString(),
  };
}

const CATEGORY_KEYWORDS = [
  { category: 'Frutería', words: ['manzana', 'platano', 'naranja', 'pera', 'fresa', 'tomate', 'lechuga', 'patata', 'cebolla', 'ajo', 'limon', 'aguacate', 'uva', 'melon', 'sandia', 'fruta', 'verdura', 'zanahoria', 'pepino', 'pimiento'] },
  { category: 'Carnicería', words: ['pollo', 'pechuga', 'carne', 'ternera', 'cerdo', 'lomo', 'hamburguesa', 'jamon', 'pavo', 'chorizo', 'salchicha', 'filete', 'bacon'] },
  { category: 'Pescadería', words: ['pescado', 'salmon', 'merluza', 'atun', 'gamba', 'langostino', 'calamar', 'bacalao', 'dorada', 'lubina', 'sardina'] },
  { category: 'Lácteos', words: ['leche', 'yogur', 'queso', 'mantequilla', 'nata', 'huevo', 'huevos', 'kefir', 'flan', 'cuajada'] },
  { category: 'Panadería', words: ['pan', 'barra', 'baguette', 'bollo', 'croissant', 'magdalena', 'galleta', 'tostada', 'molde', 'brioche'] },
  { category: 'Bebidas', words: ['agua', 'zumo', 'refresco', 'cola', 'cerveza', 'vino', 'cafe', 'te', 'infusion', 'batido'] },
  { category: 'Limpieza', words: ['papel', 'detergente', 'suavizante', 'lejia', 'fregasuelos', 'lavavajillas', 'esponja', 'bolsa', 'basura', 'jabon', 'champu', 'gel', 'pasta de dientes'] },
  { category: 'Despensa', words: ['aceite', 'arroz', 'pasta', 'macarrones', 'espagueti', 'lenteja', 'garbanzo', 'alubia', 'azucar', 'sal', 'harina', 'tomate frito', 'conserva', 'cereal'] },
];

export function inferCategory(name, fallback = 'Otros') {
  const norm = normalizeProductName(name);
  for (const entry of CATEGORY_KEYWORDS) {
    if (entry.words.some((w) => norm.includes(w))) {
      return entry.category;
    }
  }
  return fallback || 'Otros';
}

export function addItem(state, { name, qty = 1, unit = 'ud', category = 'Otros', price = null }) {
  const cleanName = String(name || '').trim();
  if (!cleanName) return state;

  const catalog = state.priceCatalog || {};
  const normKey = normalizeProductName(cleanName);
  const parsedQty = Math.max(1, Number(qty) || 1);
  const hasExplicitPrice = price !== null && price !== '' && !Number.isNaN(Number(price));
  const parsedPrice = hasExplicitPrice
    ? Math.max(0, Number(price))
    : (catalog[normKey] != null ? catalog[normKey] : null);

  const nextCatalog = { ...catalog };
  if (parsedPrice != null) {
    nextCatalog[normKey] = parsedPrice;
  }

  const prevCounts = state.purchaseCounts || {};
  const prevEntry = prevCounts[normKey] || { count: 0 };
  const nextCounts = {
    ...prevCounts,
    [normKey]: {
      name: cleanName,
      qty: 1,
      unit: unit || 'ud',
      category: category && category !== 'Otros' ? category : inferCategory(cleanName),
      price: parsedPrice,
      count: (prevEntry.count || 0) + 1,
    },
  };

  const newItem = {
    id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    qty: parsedQty,
    unit: unit || 'ud',
    category: category || 'Otros',
    price: parsedPrice,
    bought: false,
    createdAt: new Date().toISOString(),
  };

  return {
    ...state,
    items: [newItem, ...state.items],
    priceCatalog: nextCatalog,
    purchaseCounts: nextCounts,
    updatedAt: new Date().toISOString(),
  };
}

export function updateItemQty(state, id, delta) {
  return {
    ...state,
    items: state.items.map((item) =>
      item.id === id ? { ...item, qty: Math.max(1, (Number(item.qty) || 1) + delta) } : item
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function updateItemPrice(state, id, price) {
  const hasPrice = price !== null && price !== '' && !Number.isNaN(Number(price));
  const parsedPrice = hasPrice ? Math.max(0, Number(price)) : null;
  const nextCatalog = { ...(state.priceCatalog || {}) };

  const items = state.items.map((item) => {
    if (item.id !== id) return item;
    if (parsedPrice != null) {
      nextCatalog[normalizeProductName(item.name)] = parsedPrice;
    }
    return { ...item, price: parsedPrice };
  });

  return {
    ...state,
    items,
    priceCatalog: nextCatalog,
    updatedAt: new Date().toISOString(),
  };
}

export function toggleItem(state, id) {
  return {
    ...state,
    items: state.items.map((item) =>
      item.id === id ? { ...item, bought: !item.bought } : item
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function removeItem(state, id) {
  return {
    ...state,
    items: state.items.filter((item) => item.id !== id),
    updatedAt: new Date().toISOString(),
  };
}

export function clearBought(state) {
  return {
    ...state,
    items: state.items.filter((item) => !item.bought),
    updatedAt: new Date().toISOString(),
  };
}

export function uncheckAll(state) {
  return {
    ...state,
    items: state.items.map((item) => ({ ...item, bought: false })),
    updatedAt: new Date().toISOString(),
  };
}

export function getStats(state) {
  const totalCount = state.items.length;
  const boughtCount = state.items.filter((i) => i.bought).length;
  const pendingCount = totalCount - boughtCount;
  let estimatedTotal = 0;
  let boughtTotal = 0;
  let pendingTotal = 0;

  for (const item of state.items) {
    if (item.price == null) continue;
    const subtotal = item.price * item.qty;
    estimatedTotal += subtotal;
    if (item.bought) {
      boughtTotal += subtotal;
    } else {
      pendingTotal += subtotal;
    }
  }

  const progress = totalCount === 0 ? 0 : Math.round((boughtCount / totalCount) * 100);
  return { totalCount, boughtCount, pendingCount, estimatedTotal, boughtTotal, pendingTotal, progress };
}

export function getTopQuickSuggestions(state, limit = 8) {
  const counts = Object.values(state.purchaseCounts || {})
    .sort((a, b) => (b.count || 0) - (a.count || 0));

  const seen = new Set();
  const result = [];

  for (const entry of counts) {
    const key = normalizeProductName(entry.name);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      name: entry.name,
      qty: entry.qty || 1,
      unit: entry.unit || 'ud',
      category: entry.category || 'Otros',
      price: entry.price ?? null,
      count: entry.count || 0,
    });
    if (result.length >= limit) return result;
  }

  for (const sug of QUICK_SUGGESTIONS) {
    const key = normalizeProductName(sug.name);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(sug);
    if (result.length >= limit) break;
  }

  return result;
}

export function exportStateAsJson(state) {
  const categorized = {};
  for (const item of state.items) {
    const cat = item.category && item.category !== 'Otros'
      ? item.category
      : inferCategory(item.name);
    if (!categorized[cat]) categorized[cat] = [];
    categorized[cat].push({ ...item, category: cat });
  }
  return {
    ...state,
    categorizedItems: categorized,
  };
}

export function formatListAsText(state) {
  const pending = state.items.filter((i) => !i.bought);
  const bought = state.items.filter((i) => i.bought);
  const stats = getStats(state);

  const lines = ['🛒 *Lista de la compra - Mercaclavazo*', ''];

  if (pending.length > 0) {
    lines.push('📌 *Pendientes (clasificados):*');
    const byCat = new Map();
    for (const item of pending) {
      const cat = item.category && item.category !== 'Otros'
        ? item.category
        : inferCategory(item.name);
      if (!byCat.has(cat)) byCat.set(cat, []);
      byCat.get(cat).push(item);
    }
    for (const [cat, items] of byCat.entries()) {
      lines.push(`\n*${cat}*`);
      for (const item of items) {
        const priceStr = item.price != null ? ` (~${(item.price * item.qty).toFixed(2)} €)` : '';
        lines.push(`- [ ] ${item.name} (${item.qty} ${item.unit})${priceStr}`);
      }
    }
    lines.push('');
  }

  if (bought.length > 0) {
    lines.push('✅ *En el carro:*');
    for (const item of bought) {
      lines.push(`- [x] ${item.name} (${item.qty} ${item.unit})`);
    }
    lines.push('');
  }

  if (stats.estimatedTotal > 0) {
    lines.push(`💶 Total estimado: ${stats.estimatedTotal.toFixed(2)} €`);
  }

  return lines.join('\n').trim();
}
