import { CONFIG } from './config.js';
import { listProducts, createOrder } from './data.js';
import {
  renderChrome, img, esc, $, getCountry, countryName, priceOf, formatPrice,
  variantStock, getCart, setCart,
} from './ui.js';

renderChrome('');

const c = getCountry();
const products = await listProducts();
const customer = { name: '', phone: '' };
let sent = null;

// Cruza el carrito guardado con el stock actual (puede haber cambiado desde que se agregó)
function lines() {
  return getCart().map(it => {
    const p = products.find(x => x.id === it.productId);
    const v = p?.variants.find(x => x.id === it.variantId);
    const price = p ? priceOf(p, c) : null;
    const stock = v ? variantStock(v, c) : 0;
    const ok = p && v && price !== null && p.status !== 'preventa' && stock > 0;
    return { it, p, v, price, stock, ok, qty: ok ? Math.min(it.qty, stock) : 0 };
  });
}

function render() {
  const ls = lines();
  const total = ls.reduce((s, l) => s + (l.ok ? l.price * l.qty : 0), 0);
  const valid = ls.filter(l => l.ok);

  $('#main').innerHTML = `
    <section class="wrap narrow">
      <h1>Tu carrito</h1>
      <p class="muted small">Comprando desde ${countryName(c)} · precios en ${CONFIG.countries[c].currency}</p>
      ${ls.length ? `
        ${ls.map((l, i) => `
          <div class="cart-item">
            ${img(l.p?.images[0], l.p?.name || '', '[Foto]')}
            <div>
              <h3>${esc(l.p?.name || 'Producto no disponible')}</h3>
              ${l.v && l.v.name !== 'Único' ? `<p class="muted small">${esc(l.v.name)}</p>` : ''}
              ${l.ok ? `
                <div class="qty" aria-label="Cantidad">
                  <button type="button" data-i="${i}" data-q="-1" aria-label="Menos">−</button><span>${l.qty}</span><button type="button" data-i="${i}" data-q="1" aria-label="Más" ${l.qty >= l.stock ? 'disabled' : ''}>+</button>
                </div>
                ${l.it.qty > l.stock ? `<p class="warn">Solo quedan ${l.stock}</p>` : ''}`
                : '<p class="warn">Ya no está disponible</p>'}
              <button class="remove" type="button" data-remove="${i}">Quitar</button>
            </div>
            <div class="small">${l.ok ? formatPrice(l.price * l.qty, c) : ''}</div>
          </div>`).join('')}
        <div class="cart-total"><span>Total</span><span>${formatPrice(total, c)}</span></div>
        <label for="c-name">Tu nombre</label>
        <input id="c-name" autocomplete="name" value="${esc(customer.name)}">
        <label for="c-phone">Tu teléfono (opcional)</label>
        <input id="c-phone" type="tel" autocomplete="tel" value="${esc(customer.phone)}">
        <p></p>
        <button class="btn btn-dark" id="send" type="button" ${valid.length ? '' : 'disabled'}>Enviar pedido por WhatsApp</button>
        <p class="warn small" id="send-err" aria-live="polite"></p>
        <p class="note">Te va a abrir WhatsApp con el pedido listo para enviar. Ahí coordinamos el pago y el envío con vos.</p>`
      : `${sent ? `<p class="sent">¡Gracias! Tu pedido <b>#${sent}</b> quedó registrado. Si no se abrió WhatsApp, escribinos mencionando ese número.</p>` : '<p class="empty">Tu carrito está vacío.</p>'}
         <a class="btn" href="coleccion.html">Ver colección</a>`}
    </section>`;
}

$('#main').addEventListener('click', e => {
  const items = getCart();
  const q = e.target.closest('[data-q]');
  const r = e.target.closest('[data-remove]');
  if (q) {
    const it = items[q.dataset.i];
    it.qty = Math.max(1, it.qty + Number(q.dataset.q));
    setCart(items);
    render();
  } else if (r) {
    items.splice(r.dataset.remove, 1);
    setCart(items);
    render();
  } else if (e.target.id === 'send') {
    sendOrder(e.target);
  }
});

$('#main').addEventListener('input', e => {
  if (e.target.id === 'c-name') customer.name = e.target.value;
  if (e.target.id === 'c-phone') customer.phone = e.target.value;
});

// Registra el pedido (queda "pendiente" en el panel) y abre WhatsApp con el detalle
async function sendOrder(btn) {
  const valid = lines().filter(l => l.ok);
  const total = valid.reduce((s, l) => s + l.price * l.qty, 0);
  const cur = CONFIG.countries[c].currency;
  btn.disabled = true;
  // se abre antes del await para que el navegador no lo bloquee como pop-up
  const win = window.open('', '_blank');
  let number;
  try {
    number = await createOrder(c, valid.map(l => ({ variant_id: l.v.id, qty: l.qty })), customer.name.trim(), customer.phone.trim());
  } catch {
    win?.close();
    $('#send-err').textContent = 'No pudimos registrar el pedido. Probá de nuevo en un momento.';
    btn.disabled = false;
    return;
  }
  const msg = [
    `¡Hola FINOLLIS! Quiero hacer este pedido (#${number} · ${countryName(c)}):`,
    '',
    ...valid.map(l => `• ${l.qty} × ${l.p.name}${l.v.name !== 'Único' ? ` (${l.v.name})` : ''} — ${cur} ${(l.price * l.qty).toLocaleString('es-UY')}`),
    '',
    `Total: ${cur} ${total.toLocaleString('es-UY')}`,
    customer.name.trim() ? `Nombre: ${customer.name.trim()}` : '',
  ].filter((x, i, a) => x || a[i - 1]).join('\n');
  const url = `https://wa.me/${CONFIG.countries[c].whatsapp}?text=${encodeURIComponent(msg)}`;
  if (win) win.location.href = url; else location.href = url;
  setCart([]);
  sent = number;
  render();
}

render();
