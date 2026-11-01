import { getProduct } from './data.js';
import {
  renderChrome, bindSubscribeForms, img, esc, $, getCountry, countryName,
  priceOf, formatPrice, variantStock, productStock, availability, addToCart, getCart,
} from './ui.js';

renderChrome('coleccion');

const slug = new URLSearchParams(location.search).get('p');
const p = slug ? await getProduct(slug) : null;
const c = getCountry();

if (!p) {
  $('#main').innerHTML = `<section class="wrap empty"><h1>No encontramos este producto</h1>
    <p><a class="btn btn-inline" href="coleccion.html">Ver la colección</a></p></section>`;
} else {
  document.title = `${p.name} · FINOLLIS`;
  render();
}

function stockText(country) {
  if (p.status === 'preventa') return 'Preventa';
  if (priceOf(p, country) === null) return 'No se vende en este país';
  const n = productStock(p, country);
  if (n === 0) return 'Agotado';
  if (n <= 3) return `Quedan ${n} ${n === 1 ? 'unidad' : 'unidades'}`;
  return 'Disponible';
}

function render() {
  const price = priceOf(p);
  const a = availability(p);
  const showVariants = p.variants.length > 1 || (p.variants[0] && p.variants[0].name !== 'Único');
  const images = p.images.length ? p.images : [null, null, null, null];

  $('#main').innerHTML = `
    <section class="wrap product">
      <div class="gallery">
        <div class="main">${img(images[0], p.name, '[Foto principal del producto]')}</div>
        ${images.length > 1 ? `<div class="thumbs">${images.map((u, i) =>
          `<button type="button" data-i="${i}" class="${i === 0 ? 'on' : ''}" aria-label="Foto ${i + 1}">${img(u, `${p.name} ${i + 1}`, '[Foto]')}</button>`).join('')}</div>` : ''}
      </div>

      <div class="info">
        <p class="eyebrow">${esc(p.category)}</p>
        <h1>${esc(p.name)}</h1>
        ${price !== null ? `<p class="price">${formatPrice(price)}</p>` : ''}

        ${p.status === 'preventa' ? `
          <div class="presale">
            <p class="eyebrow">Preventa</p>
            <p>Lanzamiento: ${esc(p.launch_date || 'próximamente')}</p>
            <form class="subscribe-form" data-product="${esc(p.id)}">
              <input type="email" name="email" required placeholder="Tu email" aria-label="Tu email" autocomplete="email">
              <button class="btn" type="submit">Avisarme por email</button>
              <p class="tiny muted form-msg" aria-live="polite"></p>
            </form>
          </div>` : `
          <div class="buy">
            ${showVariants ? `
              <label for="variant">Talle / opción</label>
              <select id="variant">
                <option value="">Seleccionar opción</option>
                ${p.variants.map(v => {
                  const n = variantStock(v);
                  return `<option value="${esc(v.id)}" ${n ? '' : 'disabled'}>${esc(v.name)}${n ? '' : ' — agotado'}</option>`;
                }).join('')}
              </select>` : ''}
            <p class="stock-line badge-${a.key}" id="stock-line">${esc(a.label)}</p>
            <div class="qty" aria-label="Cantidad">
              <button type="button" data-q="-1" aria-label="Menos">−</button><span id="qty">1</span><button type="button" data-q="1" aria-label="Más">+</button>
            </div>
            <p></p>
            <button class="btn btn-dark" id="add" type="button">Agregar al carrito</button>
            <p class="added" id="added" aria-live="polite"></p>
          </div>`}

        <hr>
        <dl class="by-country">
          ${['UY', 'AR'].map(k => `<dt>${countryName(k)}</dt><dd>${esc(stockText(k))}</dd>`).join('')}
        </dl>
        <hr>
        <h2>Descripción</h2>
        <p class="desc">${esc(p.description || p.short_desc)}</p>
      </div>
    </section>`;

  // Galería
  $('.thumbs')?.addEventListener('click', e => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    document.querySelectorAll('.thumbs button').forEach(x => x.classList.toggle('on', x === b));
    $('.gallery .main').innerHTML = img(images[b.dataset.i], p.name, '[Foto principal del producto]');
  });

  if (p.status === 'preventa') return bindSubscribeForms();

  // Compra
  const sel = $('#variant');
  const add = $('#add');
  let qty = 1;
  const variant = () => sel ? p.variants.find(v => v.id === sel.value) : p.variants[0];
  const inCart = v => getCart().filter(i => i.variantId === v.id).reduce((s, i) => s + i.qty, 0);
  const left = v => (v ? variantStock(v) - inCart(v) : 0);

  function sync() {
    const v = variant();
    const max = left(v);
    if (qty > max) qty = Math.max(1, max);
    $('#qty').textContent = qty;
    add.disabled = price === null || !v || max < 1;
    if (price === null) add.textContent = `No disponible en ${countryName(c)}`;
    else if (v && max < 1) add.textContent = variantStock(v) ? 'Ya tenés todo el stock en el carrito' : 'Agotado';
    else if (!v && sel) add.textContent = 'Elegí una opción';
    else add.textContent = 'Agregar al carrito';
  }

  sel?.addEventListener('change', sync);
  $('.qty').addEventListener('click', e => {
    const b = e.target.closest('[data-q]');
    if (!b) return;
    qty = Math.min(Math.max(1, qty + Number(b.dataset.q)), Math.max(1, left(variant())));
    sync();
  });
  add.addEventListener('click', () => {
    const v = variant();
    addToCart(p.id, v.id, qty);
    $('#added').innerHTML = `Agregado al carrito · <a href="carrito.html">Ver carrito</a>`;
    qty = 1;
    sync();
  });
  sync();
}
