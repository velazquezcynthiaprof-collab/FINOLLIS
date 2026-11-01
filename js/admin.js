// Panel de administradoras: ventas, productos (stock por país), portada y textos,
// colecciones, suscriptores e historial de cambios (quién y cuándo).
import * as db from './data.js';
import { CONFIG } from './config.js';
import { esc, img, $ } from './ui.js';

const main = $('#main');
let state = { tab: 'ventas', admin: '', products: [], collections: [], subs: [], orders: [], activity: [], settings: {} };

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.append(t);
  setTimeout(() => t.remove(), 2800);
}

const slugify = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const num = v => (v === '' || v === null || v === undefined ? null : Number(v));
const sum = (p, k) => p.variants.reduce((s, v) => s + (v[k] || 0), 0);
const fmt = d => (d ? new Date(d).toLocaleString('es-UY', { dateStyle: 'short', timeStyle: 'short' }) : '');
const money = (n, c) => `${CONFIG.countries[c].currency} ${Number(n).toLocaleString('es-UY')}`;
const stamp = (when, who) => when ? `${fmt(when)}${who ? ` · ${esc(who)}` : ''}` : '';

// Talles disponibles para elegir por rango
const SIZES = {
  letra: ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'],
  numero: Array.from({ length: 14 }, (_, i) => String(24 + i * 2)), // 24 a 50
};
const DEFAULT_RANGE = { letra: { from: 2, to: 5 }, numero: { from: 2, to: 11 } }; // S–XL, 28–46

// Deduce tipo y rango a partir de los talles ya guardados
function guessSizes(variants) {
  const names = variants.map(v => v.name);
  for (const type of ['letra', 'numero']) {
    const idx = names.map(n => SIZES[type].indexOf(n));
    if (idx.length && idx.every(i => i >= 0)) return { type, from: Math.min(...idx), to: Math.max(...idx) };
  }
  return { type: 'unico', from: 0, to: 0 };
}

// Ejecuta una acción con el botón deshabilitado y muestra el error si falla
async function run(btn, fn, okMsg) {
  if (btn) btn.disabled = true;
  try {
    await fn();
    if (okMsg) toast(okMsg);
    return true;
  } catch (err) {
    toast(`Error: ${err.message}`);
    if (btn) btn.disabled = false;
    return false;
  }
}

// ---------- Login ----------
async function start() {
  if (await db.isAdmin()) return enter();
  const idleOut = sessionStorage.getItem('finollis_idle_out');
  sessionStorage.removeItem('finollis_idle_out');
  main.innerHTML = `
    <form class="login" id="login">
      <h1>Ingresar</h1>
      ${db.isDemo ? '<p class="muted small">Modo demo: Supabase todavía no está configurado. Escribí cualquier email (se usa como tu nombre en el historial); la contraseña no se pide. Los cambios quedan solo en este navegador.</p>' : ''}
      <label for="email">Email</label>
      <input id="email" type="email" autocomplete="username" required>
      <label for="pass">Contraseña</label>
      <input id="pass" type="password" autocomplete="current-password" ${db.isDemo ? '' : 'required'}>
      <button class="btn btn-dark" type="submit">Entrar</button>
      <p class="err" id="err" aria-live="polite">${idleOut ? 'Tu sesión se cerró por 30 minutos sin actividad. Volvé a ingresar.' : ''}</p>
    </form>`;
  $('#login').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.target.querySelector('button');
    btn.disabled = true;
    try {
      await db.signIn($('#email').value, $('#pass').value);
      enter();
    } catch (err) {
      $('#err').textContent = err.message;
      btn.disabled = false;
    }
  });
}

async function enter() {
  state.admin = await db.currentAdmin();
  $('#who').textContent = `Hola, ${state.admin}`;
  $('#logout').hidden = false;
  watchIdle();
  await reload();
  show();
}

$('#logout').addEventListener('click', async () => {
  await db.signOut();
  location.reload();
});

// Cierre de sesión automático tras 30 minutos sin actividad (también si se recarga la página)
const IDLE_MS = 30 * 60 * 1000;
const IDLE_KEY = 'finollis_last_activity';
function watchIdle() {
  const last = Number(sessionStorage.getItem(IDLE_KEY)) || Date.now();
  const touch = () => sessionStorage.setItem(IDLE_KEY, String(Date.now()));
  const expire = async () => {
    await db.signOut();
    sessionStorage.removeItem(IDLE_KEY);
    sessionStorage.setItem('finollis_idle_out', '1');
    location.reload();
  };
  if (Date.now() - last > IDLE_MS) return expire();
  touch();
  let t = 0;
  ['click', 'keydown', 'input', 'scroll', 'touchstart'].forEach(ev =>
    addEventListener(ev, () => { if (Date.now() - t > 5000) { t = Date.now(); touch(); } }, { passive: true, capture: true }));
  setInterval(() => {
    if (Date.now() - Number(sessionStorage.getItem(IDLE_KEY)) > IDLE_MS) expire();
  }, 30000);
}

async function reload() {
  [state.products, state.collections, state.subs, state.orders, state.activity, state.settings] = await Promise.all([
    db.listProducts({ includeHidden: true }), db.listCollections(), db.listSubscribers(),
    db.listOrders(), db.listActivity(), db.getSettings(),
  ]);
}

// ---------- Pestañas ----------
const TABS = {
  ventas: ['Ventas', () => orderList()],
  productos: ['Productos', () => productList()],
  portada: ['Portada y textos', () => settingsForm()],
  colecciones: ['Colecciones', () => collectionList()],
  suscriptores: ['Suscriptores', () => subscriberList()],
  historial: ['Historial', () => activityList()],
};

function show(tab = state.tab) {
  state.tab = tab;
  const pending = state.orders.filter(o => o.status === 'pendiente').length;
  main.innerHTML = `
    <nav class="tabs">${Object.entries(TABS).map(([k, [l]]) =>
      `<button type="button" data-tab="${k}" class="${k === tab ? 'on' : ''}">${l}${k === 'ventas' && pending ? ` <span class="count">${pending}</span>` : ''}${k === 'suscriptores' ? ` (${state.subs.length})` : ''}</button>`).join('')}</nav>
    <div id="panel"></div>`;
  main.querySelector('.tabs').addEventListener('click', e => {
    const b = e.target.closest('[data-tab]');
    if (b) show(b.dataset.tab);
  });
  TABS[tab][1]();
}

async function refresh(tab) {
  await reload();
  show(tab);
}

// ---------- Ventas ----------
const STATUS_LABEL = { pendiente: 'Pendiente', confirmada: 'Confirmada', cancelada: 'Cancelada' };
let orderFilter = { status: 'pendiente', country: '' };

function orderList() {
  $('#panel').innerHTML = `
    <div class="toolbar">
      <h2>Ventas</h2>
      <button class="btn btn-dark" id="new-order" type="button">+ Ingresar venta</button>
    </div>
    <p class="hint">Los pedidos del carrito entran solos como <b>pendientes</b>. Al <b>confirmar</b> una venta se descuenta el stock del país; si después la cancelás, el stock vuelve.</p>
    <div class="toolbar">
      <select id="f-status">
        <option value="pendiente">Pendientes</option><option value="confirmada">Confirmadas</option>
        <option value="cancelada">Canceladas</option><option value="">Todas</option>
      </select>
      <select id="f-country"><option value="">UY y AR</option><option value="UY">Uruguay</option><option value="AR">Argentina</option></select>
    </div>
    <div class="list" id="olist"></div>`;
  $('#f-status').value = orderFilter.status;
  $('#f-country').value = orderFilter.country;

  const draw = () => {
    const list = state.orders.filter(o =>
      (!orderFilter.status || o.status === orderFilter.status) && (!orderFilter.country || o.country === orderFilter.country));
    const total = list.filter(o => o.status === 'confirmada');
    $('#olist').innerHTML = (list.length ? list.map(orderCard).join('') : '<p class="empty">No hay ventas con este filtro.</p>') +
      (orderFilter.status === 'confirmada' && orderFilter.country && total.length
        ? `<p class="hint">Total confirmado: <b>${money(total.reduce((s, o) => s + Number(o.total), 0), orderFilter.country)}</b></p>` : '');
  };
  draw();
  $('#f-status').addEventListener('change', e => { orderFilter.status = e.target.value; draw(); });
  $('#f-country').addEventListener('change', e => { orderFilter.country = e.target.value; draw(); });
  $('#new-order').addEventListener('click', () => manualOrderForm());

  $('#olist').addEventListener('click', async e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const o = state.orders.find(x => x.id === b.dataset.id);
    if (b.dataset.act === 'edit') return orderEditForm(o);
    const status = b.dataset.act;
    const ask = {
      confirmada: `¿Confirmar la venta #${o.number}? Se descuenta el stock de ${CONFIG.countries[o.country].name}.`,
      cancelada: `¿Cancelar el pedido #${o.number}?${o.status === 'confirmada' ? ' El stock vuelve.' : ''}`,
      pendiente: `¿Volver el pedido #${o.number} a pendiente?${o.status === 'confirmada' ? ' El stock vuelve.' : ''}`,
    }[status];
    if (!confirm(ask)) return;
    if (await run(b, () => db.setOrderStatus(o, status), `Pedido #${o.number}: ${STATUS_LABEL[status].toLowerCase()}`)) refresh('ventas');
  });
}

function orderCard(o) {
  const by = o.source === 'manual' ? `Cargada por ${esc(o.created_by || '')}` : 'Desde la web';
  return `
    <article class="order st-${o.status}">
      <header>
        <h3>#${o.number} <span class="pill ${o.status}">${STATUS_LABEL[o.status]}</span></h3>
        <span class="meta">${o.country} · ${fmt(o.created_at)} · ${by}</span>
      </header>
      ${o.customer_name || o.customer_phone ? `<p class="small">${esc(o.customer_name)}${o.customer_phone ? ` · ${esc(o.customer_phone)}` : ''}</p>` : ''}
      <ul class="items">${o.items.map(i => `<li>${i.qty} × ${esc(i.name)}${i.variant !== 'Único' ? ` (${esc(i.variant)})` : ''} <span>${money(i.price * i.qty, o.country)}</span></li>`).join('')}</ul>
      <p class="order-total">Total <b>${money(o.total, o.country)}</b></p>
      ${o.note ? `<p class="small muted">Nota: ${esc(o.note)}</p>` : ''}
      ${o.updated_by ? `<p class="meta">Última modificación: ${stamp(o.updated_at, o.updated_by)}</p>` : ''}
      <div class="order-actions">
        ${o.status !== 'confirmada' ? `<button class="btn btn-dark" data-act="confirmada" data-id="${o.id}" type="button">Confirmar venta</button>` : ''}
        ${o.status === 'pendiente' ? `<button class="btn" data-act="edit" data-id="${o.id}" type="button">Editar</button>` : ''}
        ${o.status !== 'pendiente' ? `<button class="btn" data-act="pendiente" data-id="${o.id}" type="button">Volver a pendiente</button>` : ''}
        ${o.status !== 'cancelada' ? `<button class="btn danger" data-act="cancelada" data-id="${o.id}" type="button">Cancelar</button>` : ''}
      </div>
    </article>`;
}

function orderEditForm(o) {
  o = structuredClone(o);
  $('#panel').innerHTML = `
    <form class="form" id="oform">
      <h2>Editar pedido #${o.number}</h2>
      <p class="hint">${o.country} · ${fmt(o.created_at)}</p>
      <div class="cols">
        <div><label for="o-name">Nombre</label><input id="o-name" value="${esc(o.customer_name)}"></div>
        <div><label for="o-phone">Teléfono</label><input id="o-phone" value="${esc(o.customer_phone)}"></div>
      </div>
      <fieldset><legend>Productos (0 = quitar)</legend>
        <table class="vtable"><tbody>
          ${o.items.map((i, k) => `<tr><td>${esc(i.name)}${i.variant !== 'Único' ? ` (${esc(i.variant)})` : ''}</td>
            <td><input type="number" min="0" step="1" data-k="${k}" value="${i.qty}" aria-label="Cantidad"></td>
            <td class="small">${money(i.price, o.country)} c/u</td></tr>`).join('')}
        </tbody></table>
      </fieldset>
      <label for="o-note">Nota interna (envío, forma de pago…)</label><textarea id="o-note" rows="3">${esc(o.note)}</textarea>
      <div class="actions">
        <button class="btn btn-dark" type="submit">Guardar</button>
        <button class="btn" type="button" id="cancel">Volver</button>
      </div>
    </form>`;
  $('#cancel').addEventListener('click', () => show('ventas'));
  $('#oform').addEventListener('submit', async e => {
    e.preventDefault();
    e.target.querySelectorAll('[data-k]').forEach(inp => (o.items[inp.dataset.k].qty = Math.max(0, parseInt(inp.value, 10) || 0)));
    Object.assign(o, { customer_name: $('#o-name').value.trim(), customer_phone: $('#o-phone').value.trim(), note: $('#o-note').value.trim() });
    if (!o.items.some(i => i.qty > 0)) return toast('El pedido tiene que tener al menos un producto. Si no, cancelalo.');
    if (await run(e.target.querySelector('[type=submit]'), () => db.updateOrder(o), 'Pedido guardado ✓')) refresh('ventas');
  });
}

function manualOrderForm() {
  const sellable = state.products.filter(p => p.status === 'disponible');
  const options = sellable.flatMap(p => p.variants.map(v =>
    `<option value="${v.id}">${esc(p.name)}${v.name !== 'Único' ? ` · ${esc(v.name)}` : ''} (UY ${v.stock_uy} / AR ${v.stock_ar})</option>`)).join('');
  let rows = [{ variant_id: '', qty: 1 }];

  $('#panel').innerHTML = `
    <form class="form" id="mform">
      <h2>Ingresar venta</h2>
      <p class="hint">Para ventas por Instagram, en persona, ferias, etc.</p>
      <div class="cols">
        <div><label for="m-country">País</label><select id="m-country"><option value="UY">Uruguay</option><option value="AR">Argentina</option></select></div>
        <div><label for="m-name">Clienta / cliente</label><input id="m-name"></div>
        <div><label for="m-phone">Teléfono</label><input id="m-phone"></div>
      </div>
      <fieldset><legend>Productos</legend>
        <table class="vtable"><thead><tr><th>Producto</th><th>Cant.</th><th></th></tr></thead><tbody id="mrows"></tbody></table>
        <button type="button" class="add-row" id="addm">+ Agregar producto</button>
      </fieldset>
      <label for="m-note">Nota interna</label><textarea id="m-note" rows="2"></textarea>
      <label class="check"><input type="checkbox" id="m-confirm" checked> Ya está pagada: confirmar y descontar stock</label>
      <div class="actions">
        <button class="btn btn-dark" type="submit">Guardar venta</button>
        <button class="btn" type="button" id="cancel">Volver</button>
      </div>
    </form>`;

  const draw = () => {
    $('#mrows').innerHTML = rows.map((r, i) => `
      <tr>
        <td><select data-r="${i}" data-k="variant_id" required><option value="">Elegir…</option>${options}</select></td>
        <td><input data-r="${i}" data-k="qty" type="number" min="1" step="1" value="${r.qty}" aria-label="Cantidad"></td>
        <td>${rows.length > 1 ? `<button type="button" class="x" data-x="${i}" aria-label="Quitar">×</button>` : ''}</td>
      </tr>`).join('');
    rows.forEach((r, i) => ($(`select[data-r="${i}"]`).value = r.variant_id));
  };
  draw();
  $('#mrows').addEventListener('input', e => {
    const { r, k } = e.target.dataset;
    if (r !== undefined) rows[r][k] = k === 'qty' ? Math.max(1, parseInt(e.target.value, 10) || 1) : e.target.value;
  });
  $('#mrows').addEventListener('click', e => {
    const x = e.target.closest('[data-x]');
    if (x) { rows.splice(x.dataset.x, 1); draw(); }
  });
  $('#addm').addEventListener('click', () => { rows.push({ variant_id: '', qty: 1 }); draw(); });
  $('#cancel').addEventListener('click', () => show('ventas'));
  $('#mform').addEventListener('submit', async e => {
    e.preventDefault();
    const country = $('#m-country').value;
    const items = rows.filter(r => r.variant_id);
    const ok = await run(e.target.querySelector('[type=submit]'), async () => {
      const number = await db.createManualOrder(country, items, $('#m-name').value.trim(), $('#m-phone').value.trim(), $('#m-note').value.trim());
      if ($('#m-confirm').checked) {
        await reload();
        await db.setOrderStatus(state.orders.find(o => o.number === number), 'confirmada');
      }
    }, 'Venta guardada ✓');
    if (ok) refresh('ventas');
  });
}

// ---------- Productos ----------
function productList() {
  $('#panel').innerHTML = `
    <div class="toolbar">
      <h2>Productos</h2>
      <button class="btn btn-dark" id="new" type="button">+ Nuevo producto</button>
    </div>
    <div class="toolbar"><input id="q" type="search" placeholder="Buscar por nombre"></div>
    <div class="list" id="plist"></div>
    ${db.isDemo ? '<p class="note"><button class="link" id="reset" type="button">Restaurar datos de ejemplo</button></p>' : ''}`;

  const draw = (q = '') => {
    const list = state.products.filter(p => p.name.toLowerCase().includes(q.toLowerCase()));
    $('#plist').innerHTML = list.length ? list.map(p => {
      const uy = sum(p, 'stock_uy'), ar = sum(p, 'stock_ar');
      return `
        <div class="row-item">
          ${img(p.images[0], p.name, 'Sin foto')}
          <div>
            <h3>${esc(p.name)}</h3>
            <div class="meta">
              <span class="pill ${p.status}">${p.status}</span>${esc(p.category)}
              · <b class="${uy ? '' : 'stock-zero'}">UY ${uy}</b> · <b class="${ar ? '' : 'stock-zero'}">AR ${ar}</b>
            </div>
            <div class="meta">Modificado ${stamp(p.updated_at || p.created_at, p.updated_by || p.created_by)}</div>
          </div>
          <button class="btn" type="button" data-edit="${esc(p.id)}">Editar</button>
        </div>`;
    }).join('') : '<p class="empty">Todavía no hay productos.</p>';
  };
  draw();
  $('#q').addEventListener('input', e => draw(e.target.value));
  $('#new').addEventListener('click', () => productForm(null));
  $('#plist').addEventListener('click', e => {
    const b = e.target.closest('[data-edit]');
    if (b) productForm(state.products.find(p => p.id === b.dataset.edit));
  });
  $('#reset')?.addEventListener('click', async () => {
    if (!confirm('¿Volver a los datos de ejemplo? Se pierden los cambios del modo demo.')) return;
    db.resetDemo();
    refresh('productos');
  });
}

function productForm(p) {
  const isNew = !p;
  p = p ? structuredClone(p) : {
    name: '', slug: '', category: 'ropa', short_desc: '', description: '', price_uy: '', price_ar: '',
    status: 'disponible', launch_date: '', images: [], sort: state.products.length,
    collection_id: state.collections.find(c => c.active)?.id || null,
    variants: [{ name: 'Único', stock_uy: 0, stock_ar: 0 }],
  };
  let images = [...p.images];
  let variants = p.variants.map(v => ({ ...v }));

  $('#panel').innerHTML = `
    <form class="form" id="pform">
      <h2>${isNew ? 'Nuevo producto' : esc(p.name)}</h2>
      ${isNew ? '' : `<p class="hint">Creado ${stamp(p.created_at, p.created_by)} · Última modificación ${stamp(p.updated_at, p.updated_by)}</p>`}
      <div class="cols">
        <div><label for="f-name">Nombre</label><input id="f-name" required value="${esc(p.name)}"></div>
        <div>
          <label for="f-status">Estado</label>
          <select id="f-status">
            <option value="disponible">Disponible (se puede comprar)</option>
            <option value="preventa">Preventa (aparece primero en el inicio)</option>
            <option value="oculto">Oculto (no se ve en la web)</option>
          </select>
        </div>
        <div><label for="f-cat">Categoría</label>
          <select id="f-cat"><option value="ropa">Ropa</option><option value="accesorios">Accesorios</option></select></div>
        <div><label for="f-col">Colección</label>
          <select id="f-col"><option value="">— Sin colección —</option>
            ${state.collections.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select>
          <p class="hint">${state.collections.length
            ? 'Sin colección = no aparece en la página Colección (sí en preventa o por link directo).'
            : 'Todavía no hay colecciones: creala en la pestaña <b>Colecciones</b>. Sin colección, el producto no aparece en la página Colección.'}</p></div>
        <div id="launch-wrap" class="full"><label for="f-launch">Fecha de lanzamiento (preventa)</label>
          <input id="f-launch" placeholder="Ej: 15 de noviembre" value="${esc(p.launch_date)}"></div>
        <div><label for="f-puy">Precio Uruguay (UYU)</label><input id="f-puy" type="number" min="0" step="1" inputmode="numeric" value="${esc(p.price_uy ?? '')}">
          <p class="hint">Vacío = no se vende en Uruguay</p></div>
        <div><label for="f-par">Precio Argentina (ARS)</label><input id="f-par" type="number" min="0" step="1" inputmode="numeric" value="${esc(p.price_ar ?? '')}">
          <p class="hint">Vacío = no se vende en Argentina</p></div>
        <div class="full"><label for="f-short">Descripción breve</label><input id="f-short" maxlength="120" value="${esc(p.short_desc)}"></div>
        <div class="full"><label for="f-desc">Descripción completa</label><textarea id="f-desc" rows="5">${esc(p.description)}</textarea></div>
      </div>

      <fieldset>
        <legend>Fotos · la primera es la principal</legend>
        <div class="imgs" id="imgs"></div>
      </fieldset>

      <fieldset>
        <legend>Talles y stock por país</legend>
        <div class="cols">
          <div class="full"><label for="size-type">Tipo de talle</label>
            <select id="size-type">
              <option value="unico">Talle único / sin talle</option>
              <option value="letra">Letras (XXS a XXXL)</option>
              <option value="numero">Números (${SIZES.numero[0]} a ${SIZES.numero.at(-1)})</option>
            </select></div>
          <div class="size-range"><label for="size-from">Desde</label><select id="size-from"></select></div>
          <div class="size-range"><label for="size-to">Hasta</label><select id="size-to"></select></div>
        </div>
        <table class="vtable">
          <thead><tr><th>Talle</th><th>Uruguay</th><th>Argentina</th></tr></thead>
          <tbody id="vrows"></tbody>
        </table>
      </fieldset>

      <div class="actions">
        <button class="btn btn-dark" type="submit">Guardar</button>
        <button class="btn" type="button" id="cancel">Cancelar</button>
        ${isNew ? '' : '<button class="btn danger" type="button" id="del">Eliminar</button>'}
      </div>
    </form>`;

  $('#f-status').value = p.status;
  $('#f-cat').value = p.category;
  $('#f-col').value = p.collection_id || '';
  const syncLaunch = () => ($('#launch-wrap').hidden = $('#f-status').value !== 'preventa');
  $('#f-status').addEventListener('change', syncLaunch);
  syncLaunch();

  // Fotos: tocar una la hace principal; las flechas cambian el orden
  const drawImgs = () => {
    $('#imgs').innerHTML = images.map((u, i) => `
      <figure class="${i ? '' : 'main-photo'}">
        <button type="button" class="photo" data-first="${i}" aria-label="${i ? `Hacer principal la foto ${i + 1}` : 'Foto principal'}">
          <img src="${esc(u)}" alt="Foto ${i + 1}">
          ${i ? '<span class="make-main">Hacer principal</span>' : '<span class="badge-main">★ Principal</span>'}
        </button>
        <div class="tools">
          <button type="button" data-move="${i}" data-dir="-1" ${i ? '' : 'disabled'} aria-label="Mover a la izquierda">‹</button>
          <button type="button" data-rm="${i}">Quitar</button>
          <button type="button" data-move="${i}" data-dir="1" ${i < images.length - 1 ? '' : 'disabled'} aria-label="Mover a la derecha">›</button>
        </div>
      </figure>`).join('') +
      `<label class="upload">+ Subir fotos<input type="file" accept="image/*" multiple id="files"></label>`;
  };
  drawImgs();
  $('#imgs').addEventListener('click', e => {
    const f = e.target.closest('[data-first]'), r = e.target.closest('[data-rm]'), m = e.target.closest('[data-move]');
    if (f) images.unshift(...images.splice(Number(f.dataset.first), 1));
    if (r) images.splice(Number(r.dataset.rm), 1);
    if (m) {
      const i = Number(m.dataset.move), j = i + Number(m.dataset.dir);
      [images[i], images[j]] = [images[j], images[i]];
    }
    if (f || r || m) {
      drawImgs();
      if (f && f.dataset.first !== '0') toast('Foto principal cambiada · tocá Guardar para aplicarlo');
    }
  });
  $('#imgs').addEventListener('change', async e => {
    if (e.target.id !== 'files') return;
    const files = [...e.target.files];
    $('.upload').firstChild.textContent = 'Subiendo…';
    try {
      for (const file of files) images.push(await db.uploadImage(file));
    } catch (err) {
      toast(`No se pudo subir: ${err.message}`);
    }
    drawImgs();
  });

  // Talles: tipo (único / letras / números) + rango desde-hasta. Al cambiar el rango
  // se conserva el stock (y el id) de los talles que siguen estando.
  const kept = new Map(variants.map(v => [v.name, v]));
  const size = guessSizes(variants);
  $('#size-type').value = size.type;

  const drawVariants = () => {
    $('#vrows').innerHTML = variants.map((v, i) => `
      <tr>
        <td class="size-name">${esc(v.name)}</td>
        <td><input data-v="${i}" data-k="stock_uy" type="number" min="0" step="1" inputmode="numeric" value="${v.stock_uy}" aria-label="Stock Uruguay talle ${esc(v.name)}"></td>
        <td><input data-v="${i}" data-k="stock_ar" type="number" min="0" step="1" inputmode="numeric" value="${v.stock_ar}" aria-label="Stock Argentina talle ${esc(v.name)}"></td>
      </tr>`).join('');
  };
  const applySizes = () => {
    variants.forEach(v => kept.set(v.name, v));
    const names = size.type === 'unico' ? ['Único'] : SIZES[size.type].slice(size.from, size.to + 1);
    variants = names.map(n => kept.get(n) || { name: n, stock_uy: 0, stock_ar: 0 });
    drawVariants();
  };
  const drawRange = () => {
    document.querySelectorAll('.size-range').forEach(el => (el.hidden = size.type === 'unico'));
    if (size.type === 'unico') return;
    const opts = SIZES[size.type].map((n, i) => `<option value="${i}">${n}</option>`).join('');
    $('#size-from').innerHTML = $('#size-to').innerHTML = opts;
    $('#size-from').value = size.from;
    $('#size-to').value = size.to;
  };
  $('#size-type').addEventListener('change', e => {
    size.type = e.target.value;
    if (size.type !== 'unico') Object.assign(size, DEFAULT_RANGE[size.type]);
    drawRange();
    applySizes();
  });
  ['from', 'to'].forEach(k => $(`#size-${k}`).addEventListener('change', e => {
    size[k] = Number(e.target.value);
    if (size.from > size.to) [size.from, size.to] = [size.to, size.from];
    drawRange();
    applySizes();
  }));
  $('#vrows').addEventListener('input', e => {
    const { v, k } = e.target.dataset;
    if (v !== undefined) variants[v][k] = Math.max(0, parseInt(e.target.value, 10) || 0);
  });
  drawRange();
  applySizes();

  $('#cancel').addEventListener('click', () => show('productos'));
  $('#del')?.addEventListener('click', async e => {
    if (!confirm(`¿Eliminar “${p.name}”? No se puede deshacer.`)) return;
    if (await run(e.target, () => db.deleteProduct(p), 'Producto eliminado')) refresh('productos');
  });

  $('#pform').addEventListener('submit', async e => {
    e.preventDefault();
    const name = $('#f-name').value.trim();
    const { variants: _v, ...base } = p;
    const row = {
      ...base,
      name,
      slug: isNew ? slugify(name) : p.slug,
      status: $('#f-status').value,
      category: $('#f-cat').value,
      collection_id: $('#f-col').value || null,
      launch_date: $('#f-launch').value.trim(),
      price_uy: num($('#f-puy').value),
      price_ar: num($('#f-par').value),
      short_desc: $('#f-short').value.trim(),
      description: $('#f-desc').value.trim(),
      images,
    };
    if (!row.slug) return toast('El nombre no es válido.');
    const ok = await run(e.target.querySelector('[type=submit]'),
      () => db.saveProduct(row, variants.map(v => ({ ...v, name: v.name.trim() || 'Único' }))), 'Guardado ✓');
    if (ok) refresh('productos');
  });
}

// ---------- Portada y textos ----------
function settingsForm() {
  const s = { ...state.settings };
  const imgField = (key, label, wide) => `
    <fieldset><legend>${label}</legend>
      <div class="imgs ${wide ? 'wide' : ''}" data-img="${key}"></div>
    </fieldset>`;
  $('#panel').innerHTML = `
    <form class="form" id="sform">
      <h2>Portada y textos</h2>
      <p class="hint">Lo que se ve en el Inicio y en La marca. Las preventas aparecen solas arriba de la portada.</p>
      <h3 class="sub-h">Portada del inicio</h3>
      <fieldset><legend>Fotos de portada · pasan solas cada 6 segundos</legend>
        <p class="hint">Mejor horizontales (en celular se recortan al centro). El orden de la lista es el orden en que aparecen.
          Si una foto no tiene título o texto propio, usa el <b>texto común</b> de abajo.</p>
        <div id="slides" class="slides"></div>
        <label class="upload upload-wide">+ Subir fotos de portada<input type="file" accept="image/*" multiple data-slides></label>
      </fieldset>
      <label for="s-eyebrow">Texto chico de arriba</label><input id="s-eyebrow" data-s="hero_eyebrow">
      <label for="s-title">Título común</label><input id="s-title" data-s="hero_title">
      <label for="s-text">Texto común</label><textarea id="s-text" rows="3" data-s="hero_text"></textarea>
      <label for="s-button">Texto del botón (lleva a los productos)</label><input id="s-button" data-s="hero_button">
      <h3 class="sub-h">La marca</h3>
      <label for="s-mtitle">Título</label><input id="s-mtitle" data-s="marca_title">
      <label for="s-mtext">Texto (dejá una línea en blanco entre párrafos)</label><textarea id="s-mtext" rows="7" data-s="marca_text"></textarea>
      ${imgField('marca_image', 'Foto de La marca (opcional)', true)}
      <div class="actions">
        <button class="btn btn-dark" type="submit">Guardar</button>
        <a class="btn" href="index.html" target="_blank">Ver la web</a>
      </div>
    </form>`;
  document.querySelectorAll('[data-s]').forEach(el => (el.value = s[el.dataset.s] || ''));

  const drawImg = key => {
    const box = $(`[data-img="${key}"]`);
    box.innerHTML = (s[key] ? `<figure><img src="${esc(s[key])}" alt="">
      <div class="tools"><span></span><button type="button" data-rmimg="${key}">Quitar</button></div></figure>` : '') +
      `<label class="upload">${s[key] ? 'Cambiar' : '+ Subir'} foto<input type="file" accept="image/*" data-up="${key}"></label>`;
  };
  ['marca_image'].forEach(drawImg);

  // Fotos de portada con título/texto propio opcional
  let slides = db.heroSlides(s).map(x => ({ ...x }));
  const drawSlides = () => {
    $('#slides').innerHTML = slides.length ? slides.map((sl, i) => `
      <div class="slide-item">
        <div class="slide-thumb">
          <img src="${esc(sl.url)}" alt="Portada ${i + 1}">
          <div class="tools">
            <button type="button" data-smove="${i}" data-dir="-1" ${i ? '' : 'disabled'} aria-label="Subir">‹</button>
            <span class="muted">${i + 1}</span>
            <button type="button" data-smove="${i}" data-dir="1" ${i < slides.length - 1 ? '' : 'disabled'} aria-label="Bajar">›</button>
            <button type="button" data-srm="${i}">Quitar</button>
          </div>
        </div>
        <div class="slide-fields">
          <label for="sl-t${i}">Título propio (opcional)</label>
          <input id="sl-t${i}" data-sl="${i}" data-k="title" value="${esc(sl.title || '')}" placeholder="${esc($('#s-title').value)}">
          <label for="sl-x${i}">Texto propio (opcional)</label>
          <textarea id="sl-x${i}" data-sl="${i}" data-k="text" rows="2" placeholder="${esc($('#s-text').value)}">${esc(sl.text || '')}</textarea>
        </div>
      </div>`).join('') : '<p class="hint">Todavía no hay fotos de portada.</p>';
  };
  drawSlides();
  $('#slides').addEventListener('input', e => {
    const { sl, k } = e.target.dataset;
    if (sl !== undefined) slides[sl][k] = e.target.value;
  });
  $('#slides').addEventListener('click', e => {
    const m = e.target.closest('[data-smove]'), r = e.target.closest('[data-srm]');
    if (m) {
      const i = Number(m.dataset.smove), j = i + Number(m.dataset.dir);
      [slides[i], slides[j]] = [slides[j], slides[i]];
    }
    if (r) slides.splice(Number(r.dataset.srm), 1);
    if (m || r) drawSlides();
  });
  $('#sform').addEventListener('click', e => {
    const r = e.target.closest('[data-rmimg]');
    if (r) { s[r.dataset.rmimg] = ''; drawImg(r.dataset.rmimg); }
  });
  $('#sform').addEventListener('change', async e => {
    if (e.target.hasAttribute('data-slides')) {
      const label = e.target.parentElement;
      label.firstChild.textContent = 'Subiendo…';
      try {
        for (const file of e.target.files) slides.push({ url: await db.uploadImage(file, 2400) });
      } catch (err) { toast(`No se pudo subir: ${err.message}`); }
      label.firstChild.textContent = '+ Subir fotos de portada';
      e.target.value = '';
      return drawSlides();
    }
    const key = e.target.dataset.up;
    if (!key) return;
    e.target.parentElement.firstChild.textContent = 'Subiendo…';
    try { s[key] = await db.uploadImage(e.target.files[0], 2400); }
    catch (err) { toast(`No se pudo subir: ${err.message}`); }
    drawImg(key);
  });
  $('#sform').addEventListener('submit', async e => {
    e.preventDefault();
    document.querySelectorAll('[data-s]').forEach(el => (s[el.dataset.s] = el.value.trim()));
    s.hero_images = JSON.stringify(slides.map(({ url, title, text }) => ({
      url, ...(title?.trim() ? { title: title.trim() } : {}), ...(text?.trim() ? { text: text.trim() } : {}),
    })));
    s.hero_image = '';
    const changed = Object.fromEntries(Object.entries(s).filter(([k, v]) => v !== state.settings[k]));
    if (!Object.keys(changed).length) return toast('No hay cambios.');
    if (await run(e.target.querySelector('[type=submit]'), () => db.saveSettings(changed), 'Guardado ✓')) refresh('portada');
  });
}

// ---------- Colecciones ----------
function collectionList() {
  $('#panel').innerHTML = `
    <div class="toolbar">
      <h2>Colecciones</h2>
      <button class="btn btn-dark" id="new" type="button">+ Nueva colección</button>
    </div>
    <p class="hint">La colección <b>activa</b> es la que se muestra en la página Colección.</p>
    <div class="list" id="clist">
      ${state.collections.map(c => `
        <div class="row-item">
          ${img(c.cover_url, c.name, 'Sin foto')}
          <div><h3>${esc(c.name)}</h3><div class="meta">${c.active ? '<span class="pill preventa">activa</span>' : ''}
            ${state.products.filter(p => p.collection_id === c.id).length} productos</div>
            ${c.updated_at ? `<div class="meta">Modificada ${stamp(c.updated_at, c.updated_by)}</div>` : ''}</div>
          <button class="btn" type="button" data-edit="${esc(c.id)}">Editar</button>
        </div>`).join('') || '<p class="empty">Todavía no hay colecciones.</p>'}
    </div>`;
  $('#new').addEventListener('click', () => collectionForm(null));
  $('#clist').addEventListener('click', e => {
    const b = e.target.closest('[data-edit]');
    if (b) collectionForm(state.collections.find(c => c.id === b.dataset.edit));
  });
}

function collectionForm(c) {
  const isNew = !c;
  c = c ? { ...c } : { name: '', description: '', cover_url: '', active: !state.collections.length };
  $('#panel').innerHTML = `
    <form class="form" id="cform">
      <h2>${isNew ? 'Nueva colección' : esc(c.name)}</h2>
      <label for="c-name">Nombre</label><input id="c-name" required value="${esc(c.name)}">
      <label for="c-desc">Descripción</label><textarea id="c-desc" rows="3">${esc(c.description)}</textarea>
      <fieldset><legend>Foto de portada de la colección</legend><div class="imgs wide" id="cover"></div></fieldset>
      <label class="check"><input type="checkbox" id="c-active" ${c.active ? 'checked' : ''}> Colección activa (se muestra en la web)</label>
      <div class="actions">
        <button class="btn btn-dark" type="submit">Guardar</button>
        <button class="btn" type="button" id="cancel">Cancelar</button>
        ${isNew ? '' : '<button class="btn danger" type="button" id="del">Eliminar</button>'}
      </div>
    </form>`;
  const drawCover = () => {
    $('#cover').innerHTML = (c.cover_url ? `<figure><img src="${esc(c.cover_url)}" alt="Portada">
      <div class="tools"><span></span><button type="button" id="rmcover">Quitar</button></div></figure>` : '') +
      `<label class="upload">${c.cover_url ? 'Cambiar' : '+ Subir'} portada<input type="file" accept="image/*" id="cfile"></label>`;
  };
  drawCover();
  $('#cover').addEventListener('click', e => { if (e.target.id === 'rmcover') { c.cover_url = ''; drawCover(); } });
  $('#cover').addEventListener('change', async e => {
    $('.upload').firstChild.textContent = 'Subiendo…';
    try { c.cover_url = await db.uploadImage(e.target.files[0], 2400); }
    catch (err) { toast(`No se pudo subir: ${err.message}`); }
    drawCover();
  });
  $('#cancel').addEventListener('click', () => show('colecciones'));
  $('#del')?.addEventListener('click', async e => {
    if (!confirm(`¿Eliminar la colección “${c.name}”? Los productos no se borran.`)) return;
    if (await run(e.target, () => db.deleteCollection(c), 'Colección eliminada')) refresh('colecciones');
  });
  $('#cform').addEventListener('submit', async e => {
    e.preventDefault();
    const row = { ...c, name: $('#c-name').value.trim(), description: $('#c-desc').value.trim(), active: $('#c-active').checked };
    if (await run(e.target.querySelector('[type=submit]'), () => db.saveCollection(row), 'Guardado ✓')) refresh('colecciones');
  });
}

// ---------- Suscriptores ----------
function subscriberList() {
  const nameOf = id => state.products.find(p => p.id === id)?.name || '';
  $('#panel').innerHTML = `
    <div class="toolbar">
      <h2>Suscriptores</h2>
      <button class="btn" id="csv" type="button" ${state.subs.length ? '' : 'disabled'}>Descargar CSV</button>
    </div>
    <div class="toolbar">
      <select id="filter">
        <option value="">Todos</option>
        <option value="general">Solo novedades generales</option>
        ${state.products.filter(p => state.subs.some(s => s.product_id === p.id))
          .map(p => `<option value="${esc(p.id)}">Aviso de preventa: ${esc(p.name)}</option>`).join('')}
      </select>
    </div>
    <div class="table-scroll" id="stable"></div>`;

  const rows = () => {
    const f = $('#filter').value;
    return state.subs.filter(s => !f || (f === 'general' ? !s.product_id : s.product_id === f));
  };
  const draw = () => {
    const list = rows();
    $('#stable').innerHTML = list.length ? `
      <table class="subs">
        <thead><tr><th>Email</th><th>País</th><th>Interés</th><th>Fecha</th><th></th></tr></thead>
        <tbody>${list.map(s => `
          <tr><td>${esc(s.email)}</td><td>${esc(s.country || '')}</td>
          <td>${s.product_id ? `Preventa: ${esc(nameOf(s.product_id))}` : 'Novedades'}</td>
          <td>${fmt(s.created_at)}</td>
          <td><button class="link" type="button" data-del="${esc(s.id)}">Borrar</button></td></tr>`).join('')}
        </tbody>
      </table>` : '<p class="empty">Todavía no hay suscriptores.</p>';
  };
  draw();
  $('#filter').addEventListener('change', draw);
  $('#stable').addEventListener('click', async e => {
    const b = e.target.closest('[data-del]');
    if (!b || !confirm('¿Borrar este email de la lista?')) return;
    if (await run(b, () => db.deleteSubscriber(state.subs.find(s => s.id === b.dataset.del)))) refresh('suscriptores');
  });
  $('#csv').addEventListener('click', () => {
    const lines = [['email', 'pais', 'interes', 'fecha'],
      ...rows().map(s => [s.email, s.country || '', s.product_id ? `preventa: ${nameOf(s.product_id)}` : 'novedades', s.created_at])];
    const csv = lines.map(l => l.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
    a.download = 'suscriptores-finollis.csv';
    a.click();
  });
}

// ---------- Historial ----------
function activityList() {
  const admins = [...new Set(state.activity.map(a => a.admin_name).filter(Boolean))];
  $('#panel').innerHTML = `
    <div class="toolbar">
      <h2>Historial</h2>
      <select id="h-admin"><option value="">Todas</option>${admins.map(a => `<option>${esc(a)}</option>`).join('')}</select>
    </div>
    <p class="hint">Cada cambio queda registrado con fecha, hora y quién lo hizo (últimos 200).</p>
    <div class="table-scroll" id="htable"></div>`;
  const draw = () => {
    const f = $('#h-admin').value;
    const list = state.activity.filter(a => !f || a.admin_name === f);
    $('#htable').innerHTML = list.length ? `
      <table class="subs">
        <thead><tr><th>Fecha</th><th>Quién</th><th>Qué</th><th>Detalle</th></tr></thead>
        <tbody>${list.map(a => `<tr><td class="nowrap">${fmt(a.created_at)}</td><td>${esc(a.admin_name || '')}</td>
          <td>${esc(a.action)}</td><td class="small muted">${esc(a.detail)}</td></tr>`).join('')}</tbody>
      </table>` : '<p class="empty">Todavía no hay cambios registrados.</p>';
  };
  draw();
  $('#h-admin').addEventListener('change', draw);
}

start();
