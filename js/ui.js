// Piezas compartidas por todas las páginas públicas: país, carrito, encabezado, pie, tarjetas.
import { CONFIG } from './config.js';
import { isDemo, subscribe } from './data.js';

// ---------- Utilidades ----------
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, el = document) => el.querySelector(sel);

function store(key, value) {
  try {
    if (value === undefined) return JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify(value));
  } catch { return null; }
}

// ---------- País ----------
export function getCountry() {
  const c = store('finollis_country');
  return c === 'AR' ? 'AR' : 'UY';
}
export function setCountry(c) {
  store('finollis_country', c);
  location.reload();
}
export const countryName = c => CONFIG.countries[c].name;

// ---------- Precio y stock ----------
export function priceOf(p, c = getCountry()) {
  const v = c === 'AR' ? p.price_ar : p.price_uy;
  return v === null || v === undefined || v === '' ? null : Number(v);
}
export function formatPrice(n, c = getCountry()) {
  return `<span class="currency">${CONFIG.countries[c].currency}</span> ${Number(n).toLocaleString('es-UY')}`;
}
export const variantStock = (v, c = getCountry()) => (c === 'AR' ? v.stock_ar : v.stock_uy) || 0;
export const productStock = (p, c = getCountry()) => p.variants.reduce((s, v) => s + variantStock(v, c), 0);

// Estado de un producto en un país: preventa | disponible | pocas | agotado | no-vende
export function availability(p, c = getCountry()) {
  if (p.status === 'preventa') return { key: 'preventa', label: 'Preventa' };
  if (priceOf(p, c) === null) return { key: 'no-vende', label: `No disponible en ${countryName(c)}` };
  const n = productStock(p, c);
  if (n === 0) return { key: 'agotado', label: 'Agotado' };
  if (n <= 2) return { key: 'pocas', label: 'Últimas unidades' };
  return { key: 'disponible', label: 'Disponible' };
}

// ---------- Carrito (uno por país, porque cambian stock y moneda) ----------
const cartKey = (c = getCountry()) => `finollis_cart_${c}`;
export const getCart = (c) => store(cartKey(c)) || [];
export const setCart = (items, c) => { store(cartKey(c), items); updateCartCount(); };
export function addToCart(productId, variantId, qty = 1) {
  const items = getCart();
  const it = items.find(i => i.productId === productId && i.variantId === variantId);
  it ? (it.qty += qty) : items.push({ productId, variantId, qty });
  setCart(items);
}
export const cartCount = () => getCart().reduce((s, i) => s + i.qty, 0);
function updateCartCount() {
  const el = $('#cart-count');
  if (el) el.textContent = cartCount() || '';
}

// ---------- Imágenes ----------
export function img(url, alt, placeholder = '[Imagen de producto]', cls = '') {
  return url
    ? `<img class="${cls}" src="${esc(url)}" alt="${esc(alt)}" loading="lazy">`
    : `<div class="ph ${cls}">${esc(placeholder)}</div>`;
}

// ---------- Encabezado y pie ----------
export function renderChrome(active) {
  const c = getCountry();
  const links = [['index.html', 'Inicio', 'inicio'], ['coleccion.html', 'Colección', 'coleccion'], ['marca.html', 'La marca', 'marca']];
  $('#site-header').innerHTML = `
    ${isDemo ? '<div class="demo-bar">Modo demo · datos de ejemplo guardados en este navegador</div>' : ''}
    <div class="country-bar">
      <div class="wrap country-row">
        <button type="button" class="burger" id="burger" aria-label="Abrir menú" aria-expanded="false" aria-controls="drawer">
          <span></span><span></span><span></span>
        </button>
        <span class="label">País</span>
        <div class="seg" role="group" aria-label="Elegir país">
          ${['UY', 'AR'].map(k => `<button type="button" data-country="${k}" class="${k === c ? 'on' : ''}" aria-pressed="${k === c}">${countryName(k)}</button>`).join('')}
        </div>
        <a class="cart-link" href="carrito.html" aria-label="Carrito">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 8h12l-1 12H7L6 8Zm3 0V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>
          <span id="cart-count"></span>
        </a>
      </div>
    </div>
    <div class="brand wrap">
      <a href="index.html" class="logo" aria-label="Finolli's — inicio">
        <span class="logo-script">Finolli's</span>
        <span class="logo-sub">Hecho en ${c}</span>
      </a>
      <nav class="main-nav">
        ${links.map(([href, label, key]) => `<a href="${href}" class="${key === active ? 'on' : ''}">${label}</a>`).join('')}
      </nav>
    </div>
    <div class="drawer-back" id="drawer-back" hidden></div>
    <nav class="drawer" id="drawer" aria-label="Menú" hidden>
      <button type="button" class="drawer-close" id="drawer-close" aria-label="Cerrar menú">×</button>
      <span class="logo-script drawer-logo">Finolli's</span>
      <a href="index.html">Inicio</a>
      <a href="index.html#preventa">Preventa</a>
      <a href="coleccion.html">Colección</a>
      <a class="sub" href="coleccion.html?cat=ropa">Ropa</a>
      <a class="sub" href="coleccion.html?cat=accesorios">Accesorios</a>
      <a href="marca.html">La marca</a>
      <a href="carrito.html">Carrito</a>
      <hr>
      <p class="label">País</p>
      <div class="seg">
        ${['UY', 'AR'].map(k => `<button type="button" data-country="${k}" class="${k === c ? 'on' : ''}" aria-pressed="${k === c}">${countryName(k)}</button>`).join('')}
      </div>
      <a class="small muted" href="https://instagram.com/${esc(CONFIG.instagram)}" target="_blank" rel="noopener">Instagram · ${esc(CONFIG.instagram)}</a>
    </nav>`;

  const drawer = $('#drawer'), back = $('#drawer-back'), burger = $('#burger');
  const toggle = open => {
    drawer.hidden = back.hidden = !open;
    burger.setAttribute('aria-expanded', open);
    document.body.classList.toggle('no-scroll', open);
    if (open) $('#drawer-close').focus();
  };
  burger.addEventListener('click', () => toggle(true));
  back.addEventListener('click', () => toggle(false));
  $('#drawer-close').addEventListener('click', () => toggle(false));
  drawer.addEventListener('click', e => { if (e.target.closest('a')) toggle(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !drawer.hidden) toggle(false); });

  $('#site-header').addEventListener('click', e => {
    const b = e.target.closest('[data-country]');
    if (b && b.dataset.country !== c) setCountry(b.dataset.country);
  });
  updateCartCount();

  $('#site-footer').innerHTML = `
    <div class="wrap">
      <h2 class="serif">FINOLLIS</h2>
      <p class="muted">Uruguay y Argentina</p>
      <p><a href="https://instagram.com/${esc(CONFIG.instagram)}" target="_blank" rel="noopener">Instagram · ${esc(CONFIG.instagram)}</a></p>
      <p><a href="mailto:${esc(CONFIG.email)}">Email · ${esc(CONFIG.email)}</a></p>
      <hr>
      <p class="tiny muted">© ${new Date().getFullYear()} FINOLLIS · <a href="admin.html">Administración</a></p>
    </div>`;
}

// ---------- Suscripción ----------
export function newsletterBlock() {
  return `
    <section class="newsletter">
      <div class="wrap narrow">
        <h2 class="serif">Novedades de FINOLLIS</h2>
        <p class="muted">Recibí novedades de la marca y de nuestras próximas colecciones.</p>
        <form class="subscribe-form" data-product="">
          <label for="nl-email">Tu email</label>
          <input id="nl-email" type="email" name="email" required placeholder="Ingresá tu email" autocomplete="email">
          <button class="btn" type="submit">Suscribirme</button>
          <p class="tiny muted form-msg" aria-live="polite">Podés darte de baja cuando quieras.</p>
        </form>
      </div>
    </section>`;
}

// Conecta todos los formularios .subscribe-form de la página
export function bindSubscribeForms(root = document) {
  root.querySelectorAll('.subscribe-form').forEach(form => {
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = form.querySelector('button');
      const msg = form.querySelector('.form-msg');
      btn.disabled = true;
      try {
        await subscribe(form.email.value, getCountry(), form.dataset.product || null);
        form.email.value = '';
        msg.textContent = form.dataset.product ? '¡Listo! Te avisamos apenas salga.' : '¡Gracias! Ya estás suscripta/o.';
      } catch {
        msg.textContent = 'No pudimos guardar tu email. Probá de nuevo.';
      }
      btn.disabled = false;
    });
  });
}

// ---------- Tarjeta de producto ----------
export function productCard(p, { withPrice = true } = {}) {
  const a = availability(p);
  const price = priceOf(p);
  const href = `producto.html?p=${encodeURIComponent(p.slug)}`;
  return `
    <article class="card">
      <a href="${href}" class="card-img">${img(p.images[0], p.name)}</a>
      <p class="eyebrow">${withPrice ? `<span class="badge badge-${a.key}">${esc(a.label)}</span>` : esc(p.category)}</p>
      <h3 class="serif"><a href="${href}">${esc(p.name)}</a></h3>
      ${withPrice
        ? (price !== null ? `<p class="price">${formatPrice(price)}</p>` : '')
        : `<p class="muted small">${esc(p.short_desc)}</p>`}
      ${withPrice ? `<a class="btn btn-sm" href="${href}">Ver producto</a>` : ''}
    </article>`;
}

// ---------- Cartel de preventa (centrado, con flechas si hay varias) ----------
export function presaleModal(list, collections = []) {
  if (!list.length || $('#presale-modal')) return;
  let i = 0;
  const box = document.createElement('div');
  box.className = 'pm-back';
  box.id = 'presale-modal';
  box.innerHTML = `
    <div class="pm" role="dialog" aria-modal="true" aria-label="Preventa">
      <button type="button" class="pm-close" aria-label="Cerrar">×</button>
      <div class="pm-body"></div>
      <form class="subscribe-form pm-form">
        <label for="pm-email">Avisame cuando salga</label>
        <div class="pm-row">
          <input id="pm-email" type="email" name="email" required placeholder="Tu email" autocomplete="email">
          <button class="btn btn-dark" type="submit">Avisarme</button>
        </div>
        <p class="tiny muted form-msg" aria-live="polite"></p>
      </form>
    </div>`;
  const draw = () => {
    const p = list[i];
    const price = priceOf(p);
    const href = `producto.html?p=${encodeURIComponent(p.slug)}`;
    const col = collections.find(c => c.id === p.collection_id);
    box.querySelector('.pm-body').innerHTML = `
      <a href="${href}" class="pm-img">
        ${img(p.images[0], p.name, '[Foto de preventa]')}
        ${col ? `<span class="pm-col">Colección ${esc(col.name)}</span>` : ''}
      </a>
      <div class="pm-text">
        <p class="eyebrow">Preventa${p.launch_date ? ` · Lanzamiento ${esc(p.launch_date)}` : ''}</p>
        <h2>${esc(p.name)}</h2>
        ${p.short_desc ? `<p class="muted small">${esc(p.short_desc)}</p>` : ''}
        ${price !== null ? `<p class="price">${formatPrice(price)}</p>` : ''}
        <a class="pm-link" href="${href}">Ver producto →</a>
        ${list.length > 1 ? `
          <div class="pm-nav">
            <button type="button" class="ps-arrow" data-dir="-1" aria-label="Anterior">‹</button>
            <span class="pm-count" aria-live="polite">${i + 1} / ${list.length}</span>
            <button type="button" class="ps-arrow" data-dir="1" aria-label="Siguiente">›</button>
          </div>` : ''}
      </div>`;
    const form = box.querySelector('.pm-form');
    form.dataset.product = p.id;
    form.querySelector('.form-msg').textContent = '';
  };
  const close = () => {
    box.remove();
    document.body.classList.remove('no-scroll');
    document.removeEventListener('keydown', onKey);
    if (location.hash === '#preventa') history.replaceState(null, '', location.pathname + location.search);
  };
  const move = d => { i = (i + d + list.length) % list.length; draw(); };
  const onKey = e => {
    if (e.key === 'Escape') close();
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'ArrowRight') move(1);
    if (e.key === 'ArrowLeft') move(-1);
  };
  box.addEventListener('click', e => {
    if (e.target === box || e.target.closest('.pm-close')) return close();
    const a = e.target.closest('[data-dir]');
    if (a) move(Number(a.dataset.dir));
  });
  // deslizar con el dedo
  let x0 = null;
  box.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  box.addEventListener('touchend', e => {
    if (x0 === null || list.length < 2) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 50) move(dx < 0 ? 1 : -1);
    x0 = null;
  });
  document.addEventListener('keydown', onKey);
  document.body.append(box);
  document.body.classList.add('no-scroll');
  draw();
  bindSubscribeForms(box);
  box.querySelector('.pm-close').focus();
}
