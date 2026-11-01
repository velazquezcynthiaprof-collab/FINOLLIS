// Capa de datos: Supabase si está configurado, si no MODO DEMO (localStorage).
// Todas las páginas leen productos/stock/textos desde acá, nunca del HTML.
import { CONFIG } from './config.js';
import { DEMO_SEED } from './demo-data.js';

export const isDemo = !CONFIG.supabaseUrl || !CONFIG.supabaseAnonKey;

// Textos editables desde el panel (pestaña "Portada y textos")
export const DEFAULT_SETTINGS = {
  hero_images: '[]',   // JSON: [{ url, title?, text? }] — fotos de portada que rotan
  hero_image: '',      // (versión anterior: una sola foto)
  hero_eyebrow: 'Ropa y accesorios artesanales',
  hero_title: 'Lo simple, hecho con cariño.',
  hero_text: 'FINOLLIS es una marca artesanal de ropa y accesorios, con una mirada delicada y un espíritu vintage.',
  hero_button: 'Explorar productos',
  marca_title: 'Hecho a mano, con tiempo y cariño.',
  marca_text: 'FINOLLIS nace en Uruguay de las ganas de hacer ropa y accesorios simples, delicados y con un espíritu vintage. Cada prenda se confecciona en pequeñas tandas, cuidando los materiales y los detalles.\n\nHoy llegamos a Uruguay y Argentina, y seguimos creciendo de a poco, como nos gusta.',
  marca_image: '',
};

// Fotos de portada a partir de los textos guardados
export function heroSlides(s) {
  let list = [];
  try { list = JSON.parse(s.hero_images || '[]'); } catch {}
  list = list.filter(x => x && x.url);
  if (!list.length && s.hero_image) list = [{ url: s.hero_image }];
  return list;
}

let sb = null;
async function client() {
  if (!sb) {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.58.0/+esm');
    // La sesión de las administradoras vive en sessionStorage: se borra al cerrar el navegador
    // (y la sesión vieja que pudiera haber quedado en localStorage se descarta)
    try { Object.keys(localStorage).filter(k => k.startsWith('sb-')).forEach(k => localStorage.removeItem(k)); } catch {}
    sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, { auth: { storage: sessionStorage } });
  }
  return sb;
}
function check({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}
const now = () => new Date().toISOString();
const uid = () => crypto.randomUUID();

// ---------- Modo demo ----------
const DEMO_KEY = 'finollis_demo_v2';
function demoLoad() {
  try {
    const raw = localStorage.getItem(DEMO_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return structuredClone(DEMO_SEED);
}
function demoSave(db) {
  try { localStorage.setItem(DEMO_KEY, JSON.stringify(db)); }
  catch { throw new Error('El navegador no tiene espacio para guardar (modo demo). Probá con fotos más livianas.'); }
}
const withVariants = (db, p) => ({
  ...p,
  variants: db.variants.filter(v => v.product_id === p.id).sort((a, b) => a.sort - b.sort),
});
const bySort = (a, b) => (a.sort - b.sort) || String(a.created_at).localeCompare(String(b.created_at));

// ---------- Lectura pública ----------
export async function getSettings() {
  let rows;
  if (isDemo) rows = Object.entries(demoLoad().settings).map(([key, value]) => ({ key, value }));
  else rows = check(await (await client()).from('settings').select('key, value'));
  const s = { ...DEFAULT_SETTINGS };
  rows.forEach(r => { if (r.value !== null && r.value !== '') s[r.key] = r.value; });
  return s;
}

export async function listCollections() {
  if (isDemo) return demoLoad().collections;
  return check(await (await client()).from('collections').select('*').order('created_at', { ascending: false }));
}

export async function getActiveCollection() {
  const cols = await listCollections();
  return cols.find(c => c.active) || cols[0] || null;
}

export async function listProducts({ includeHidden = false } = {}) {
  let rows;
  if (isDemo) {
    const db = demoLoad();
    rows = db.products.map(p => withVariants(db, p));
  } else {
    rows = check(await (await client()).from('products').select('*, variants(*)'));
    rows.forEach(p => p.variants.sort((a, b) => a.sort - b.sort));
  }
  rows.sort(bySort);
  return includeHidden ? rows : rows.filter(p => p.status !== 'oculto');
}

export async function getProduct(slug) {
  if (isDemo) {
    const db = demoLoad();
    const p = db.products.find(x => x.slug === slug && x.status !== 'oculto');
    return p ? withVariants(db, p) : null;
  }
  const rows = check(await (await client()).from('products').select('*, variants(*)').eq('slug', slug).limit(1));
  if (!rows[0]) return null;
  rows[0].variants.sort((a, b) => a.sort - b.sort);
  return rows[0];
}

export async function subscribe(email, country, productId = null) {
  const row = { email: email.trim().toLowerCase(), country, product_id: productId };
  if (isDemo) {
    const db = demoLoad();
    db.subscribers.push({ id: uid(), created_at: now(), ...row });
    return demoSave(db);
  }
  check(await (await client()).from('subscribers').insert(row));
}

// Pedido desde el carrito: queda "pendiente" en Ventas. items = [{variant_id, qty}]. Devuelve el número.
export async function createOrder(country, items, name = '', phone = '') {
  if (!isDemo) {
    return check(await (await client()).rpc('create_order', { p_country: country, p_items: items, p_name: name, p_phone: phone }));
  }
  const db = demoLoad();
  const order = demoBuildOrder(db, country, items);
  if (!order.items.length) throw new Error('Pedido vacío');
  Object.assign(order, { customer_name: name, customer_phone: phone, source: 'web', created_by: null });
  db.orders.push(order);
  demoSave(db);
  return order.number;
}

function demoBuildOrder(db, country, items) {
  const lines = [];
  for (const it of items) {
    const v = db.variants.find(x => x.id === it.variant_id);
    const p = v && db.products.find(x => x.id === v.product_id);
    const price = p && (country === 'UY' ? p.price_uy : p.price_ar);
    if (!p || price === null || price === undefined || price === '') continue;
    lines.push({ product_id: p.id, variant_id: v.id, name: p.name, variant: v.name, qty: Math.max(1, it.qty | 0), price: Number(price) });
  }
  return {
    id: uid(), number: db.orders.reduce((m, o) => Math.max(m, o.number), 0) + 1, country,
    items: lines, total: lines.reduce((s, l) => s + l.price * l.qty, 0),
    note: '', status: 'pendiente', created_at: now(), updated_at: now(), updated_by: null,
  };
}

// ---------- Sesión de administradoras ----------
const DEMO_ADMIN = 'finollis_demo_admin';
let adminNameCache = null;

export async function signIn(email, password) {
  if (isDemo) {
    const name = (email.split('@')[0] || 'Admin demo').replace(/^\w/, c => c.toUpperCase());
    sessionStorage.setItem(DEMO_ADMIN, name);
    return;
  }
  const { error } = await (await client()).auth.signInWithPassword({ email, password });
  if (error) throw new Error('Email o contraseña incorrectos.');
  if (!(await isAdmin())) {
    await signOut();
    throw new Error('Esta cuenta no tiene permisos de administradora.');
  }
}

export async function signOut() {
  adminNameCache = null;
  if (isDemo) return sessionStorage.removeItem(DEMO_ADMIN);
  await (await client()).auth.signOut();
}

// Nombre de la administradora logueada (null si no hay sesión de admin)
export async function currentAdmin() {
  if (isDemo) return sessionStorage.getItem(DEMO_ADMIN);
  if (adminNameCache) return adminNameCache;
  const c = await client();
  const { data } = await c.auth.getSession();
  if (!data.session) return null;
  const { data: name } = await c.rpc('admin_name');
  return (adminNameCache = name || null);
}
export const isAdmin = async () => !!(await currentAdmin());

async function log(action, detail = '') {
  if (isDemo) {
    const db = demoLoad();
    db.activity.push({ id: db.activity.length + 1, created_at: now(), admin_name: await currentAdmin(), action, detail });
    return demoSave(db);
  }
  check(await (await client()).rpc('log_activity', { p_action: action, p_detail: detail }));
}

// ---------- Escritura (admin) ----------
const stockSummary = vs => vs.map(v => `${v.name}: UY ${v.stock_uy} / AR ${v.stock_ar}`).join(', ');

export async function saveProduct(product, variants) {
  const { variants: _ignored, ...p } = product;
  const who = await currentAdmin();
  const isNew = !p.id;
  if (isNew) p.created_by = who;

  if (isDemo) {
    const db = demoLoad();
    if (db.products.some(x => x.slug === p.slug && x.id !== p.id)) throw new Error('Ya existe un producto con ese nombre.');
    if (isNew) { p.id = uid(); p.created_at = now(); }
    Object.assign(p, { updated_at: now(), updated_by: who });
    const i = db.products.findIndex(x => x.id === p.id);
    i >= 0 ? (db.products[i] = { ...db.products[i], ...p }) : db.products.push(p);
    db.variants = db.variants.filter(v => v.product_id !== p.id)
      .concat(variants.map((v, k) => ({ ...v, id: v.id || uid(), product_id: p.id, sort: k })));
    demoSave(db);
  } else {
    const c = await client();
    const saved = check(await c.from('products').upsert(p).select().single());
    p.id = saved.id;
    const keep = variants.filter(v => v.id).map(v => v.id);
    let del = c.from('variants').delete().eq('product_id', saved.id);
    if (keep.length) del = del.not('id', 'in', `(${keep.join(',')})`);
    check(await del);
    const rows = variants.map((v, k) => {
      const r = { product_id: saved.id, name: v.name, stock_uy: v.stock_uy, stock_ar: v.stock_ar, sort: k };
      if (v.id) r.id = v.id;
      return r;
    });
    // defaultToNull:false → las variantes nuevas (sin id) toman el id por defecto de la tabla
    if (rows.length) check(await c.from('variants').upsert(rows, { defaultToNull: false }));
  }
  await log(isNew ? 'Producto creado' : 'Producto editado', `${p.name} (${p.status}) · ${stockSummary(variants)}`);
  return p.id;
}

export async function deleteProduct(p) {
  if (isDemo) {
    const db = demoLoad();
    db.products = db.products.filter(x => x.id !== p.id);
    db.variants = db.variants.filter(v => v.product_id !== p.id);
    demoSave(db);
  } else {
    check(await (await client()).from('products').delete().eq('id', p.id));
  }
  await log('Producto eliminado', p.name);
}

export async function saveCollection(col) {
  const isNew = !col.id;
  if (isDemo) {
    const db = demoLoad();
    if (isNew) { col.id = uid(); col.created_at = now(); }
    Object.assign(col, { updated_at: now(), updated_by: await currentAdmin() });
    if (col.active) db.collections.forEach(c => (c.active = false));
    const i = db.collections.findIndex(c => c.id === col.id);
    i >= 0 ? (db.collections[i] = col) : db.collections.unshift(col);
    demoSave(db);
  } else {
    const c = await client();
    if (col.active) check(await c.from('collections').update({ active: false }).neq('id', col.id || '00000000-0000-0000-0000-000000000000'));
    check(await c.from('collections').upsert(col));
  }
  await log(isNew ? 'Colección creada' : 'Colección editada', col.name);
}

export async function deleteCollection(col) {
  if (isDemo) {
    const db = demoLoad();
    db.collections = db.collections.filter(c => c.id !== col.id);
    db.products.forEach(p => { if (p.collection_id === col.id) p.collection_id = null; });
    demoSave(db);
  } else {
    check(await (await client()).from('collections').delete().eq('id', col.id));
  }
  await log('Colección eliminada', col.name);
}

export async function saveSettings(values) {
  const keys = Object.keys(values);
  if (isDemo) {
    const db = demoLoad();
    Object.assign(db.settings, values);
    demoSave(db);
  } else {
    check(await (await client()).from('settings').upsert(keys.map(key => ({ key, value: values[key] }))));
  }
  await log('Portada y textos editados', keys.join(', '));
}

export async function listSubscribers() {
  if (isDemo) return [...demoLoad().subscribers].reverse();
  return check(await (await client()).from('subscribers').select('*').order('created_at', { ascending: false }));
}

export async function deleteSubscriber(s) {
  if (isDemo) {
    const db = demoLoad();
    db.subscribers = db.subscribers.filter(x => x.id !== s.id);
    demoSave(db);
  } else {
    check(await (await client()).from('subscribers').delete().eq('id', s.id));
  }
  await log('Suscriptor borrado', s.email);
}

// ---------- Ventas ----------
export async function listOrders() {
  if (isDemo) return [...demoLoad().orders].reverse();
  return check(await (await client()).from('orders').select('*').order('created_at', { ascending: false }));
}

// Venta cargada a mano por una administradora
export async function createManualOrder(country, items, name, phone, note) {
  const who = await currentAdmin();
  let number;
  if (isDemo) {
    const db = demoLoad();
    const o = demoBuildOrder(db, country, items);
    Object.assign(o, { customer_name: name, customer_phone: phone, note, source: 'manual', created_by: who });
    db.orders.push(o);
    demoSave(db);
    number = o.number;
  } else {
    number = check(await (await client()).rpc('create_order', { p_country: country, p_items: items, p_name: name, p_phone: phone }));
    check(await (await client()).from('orders').update({ source: 'manual', created_by: who, note }).eq('number', number));
  }
  await log('Venta ingresada', `Pedido #${number} (${country})`);
  return number;
}

// Editar cliente, nota o cantidades de un pedido que NO está confirmado
export async function updateOrder(o) {
  const items = o.items.filter(i => i.qty > 0);
  const fields = {
    customer_name: o.customer_name, customer_phone: o.customer_phone, note: o.note,
    items, total: items.reduce((s, i) => s + i.price * i.qty, 0),
  };
  if (isDemo) {
    const db = demoLoad();
    const cur = db.orders.find(x => x.id === o.id);
    if (cur.status === 'confirmada') throw new Error('Para editar una venta confirmada, primero pasala a pendiente.');
    Object.assign(cur, fields, { updated_at: now(), updated_by: await currentAdmin() });
    demoSave(db);
  } else {
    check(await (await client()).from('orders').update(fields).eq('id', o.id).neq('status', 'confirmada'));
  }
  await log('Venta editada', `Pedido #${o.number}`);
}

// confirmada descuenta stock; salir de confirmada lo devuelve
export async function setOrderStatus(o, status) {
  if (!isDemo) return check(await (await client()).rpc('set_order_status', { p_order: o.id, p_status: status }));
  const db = demoLoad();
  const cur = db.orders.find(x => x.id === o.id);
  if (cur.status === status) return;
  const sign = status === 'confirmada' ? -1 : cur.status === 'confirmada' ? 1 : 0;
  const key = cur.country === 'AR' ? 'stock_ar' : 'stock_uy';
  if (sign) {
    for (const it of cur.items) {
      const v = db.variants.find(x => x.id === it.variant_id);
      if (v && v[key] + sign * it.qty < 0) throw new Error(`No hay stock suficiente de ${it.name} (${it.variant}).`);
    }
    cur.items.forEach(it => {
      const v = db.variants.find(x => x.id === it.variant_id);
      if (v) v[key] += sign * it.qty;
    });
  }
  Object.assign(cur, { status, updated_at: now(), updated_by: await currentAdmin() });
  demoSave(db);
  await log(`Venta ${status}`, `Pedido #${cur.number} (${cur.country})`);
}

export async function listActivity() {
  if (isDemo) return [...demoLoad().activity].reverse().slice(0, 200);
  return check(await (await client()).from('activity').select('*').order('created_at', { ascending: false }).limit(200));
}

// ---------- Fotos ----------
// Achica la foto en el navegador antes de subirla (más rápido y liviano)
async function shrink(file, max = 1600, quality = 0.85) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise(res => canvas.toBlob(res, 'image/jpeg', quality));
}

export async function uploadImage(file, max) {
  if (isDemo) {
    const blob = await shrink(file, 700, 0.7);
    return new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
  }
  const blob = await shrink(file, max);
  const path = `${new Date().getFullYear()}/${uid()}.jpg`;
  const c = await client();
  check(await c.storage.from('fotos').upload(path, blob, { contentType: 'image/jpeg' }));
  return c.storage.from('fotos').getPublicUrl(path).data.publicUrl;
}

export function resetDemo() {
  try { localStorage.removeItem(DEMO_KEY); } catch {}
}
