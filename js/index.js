import { getActiveCollection, listProducts, getSettings } from './data.js';
import {
  renderChrome, newsletterBlock, bindSubscribeForms, productCard, img, esc, $, priceOf, formatPrice,
} from './ui.js';

renderChrome('inicio');

const [col, products, s] = await Promise.all([getActiveCollection(), listProducts(), getSettings()]);
const firstOf = cat => products.find(p => p.category === cat && p.images[0])?.images[0];
const presales = products.filter(p => p.status === 'preventa');
const cover = s.hero_image || col?.cover_url;

// Preventas: lo primero que se ve. Si hay varias, se navega entre ellas.
const presaleBlock = !presales.length ? '' : `
  <section class="presales" id="preventa" aria-roledescription="carrusel" aria-label="Preventas">
    <div class="ps-track" id="ps-track">
      ${presales.map((p, i) => {
        const price = priceOf(p);
        const href = `producto.html?p=${encodeURIComponent(p.slug)}`;
        return `
          <article class="ps-slide" aria-label="${i + 1} de ${presales.length}">
            <a href="${href}" class="ps-img">${img(p.images[0], p.name, '[Foto de preventa]')}</a>
            <div class="ps-text">
              <p class="eyebrow">Preventa${p.launch_date ? ` · Lanzamiento ${esc(p.launch_date)}` : ''}</p>
              <h2>${esc(p.name)}</h2>
              <p class="muted">${esc(p.short_desc)}</p>
              ${price !== null ? `<p class="price">${formatPrice(price)}</p>` : ''}
              <a class="btn" href="${href}">Quiero que me avisen</a>
            </div>
          </article>`;
      }).join('')}
    </div>
    ${presales.length > 1 ? `
      <div class="ps-nav wrap">
        <button type="button" class="ps-arrow" data-dir="-1" aria-label="Anterior">‹</button>
        <div class="ps-dots">${presales.map((_, i) => `<button type="button" data-i="${i}" aria-label="Preventa ${i + 1}"></button>`).join('')}</div>
        <button type="button" class="ps-arrow" data-dir="1" aria-label="Siguiente">›</button>
      </div>` : ''}
  </section>`;

$('#main').innerHTML = `
  ${presaleBlock}

  <section class="hero ${cover ? 'has-img' : ''}">
    ${img(cover, 'FINOLLIS', '[Foto de portada]', 'hero-img')}
    <div class="hero-text">
      <div class="wrap">
        <p class="eyebrow">${esc(s.hero_eyebrow)}</p>
        <h1>${esc(s.hero_title)}</h1>
        <p>${esc(s.hero_text)}</p>
        <a class="btn" href="coleccion.html">${esc(s.hero_button)}</a>
      </div>
    </div>
  </section>

  <section class="wrap section">
    <div class="cats">
      <a class="cat" href="coleccion.html?cat=ropa">${img(firstOf('ropa'), 'Ropa', '[Foto]')}<span>Ropa</span></a>
      <a class="cat" href="coleccion.html?cat=accesorios">${img(firstOf('accesorios'), 'Accesorios', '[Foto]')}<span>Accesorios</span></a>
    </div>
  </section>

  <section class="wrap section">
    <div class="section-head">
      <h2>Nuestra colección</h2>
      ${col ? `<p class="muted small">${esc(col.name)}</p>` : ''}
    </div>
    ${products.length
      ? `<div class="grid">${products.filter(p => p.status !== 'preventa').slice(0, 8).map(p => productCard(p, { withPrice: false })).join('')}</div>`
      : '<p class="empty">Pronto vas a ver nuestras prendas acá.</p>'}
  </section>

  ${newsletterBlock()}`;

bindSubscribeForms();

// Carrusel (deslizar con el dedo, flechas o puntos)
const track = $('#ps-track');
if (track && presales.length > 1) {
  const dots = [...document.querySelectorAll('.ps-dots button')];
  const current = () => Math.round(track.scrollLeft / track.clientWidth);
  const go = i => track.scrollTo({ left: ((i + presales.length) % presales.length) * track.clientWidth, behavior: 'smooth' });
  const mark = () => dots.forEach((d, i) => d.classList.toggle('on', i === current()));
  track.addEventListener('scroll', () => requestAnimationFrame(mark), { passive: true });
  document.querySelector('.ps-nav').addEventListener('click', e => {
    const a = e.target.closest('[data-dir]'), d = e.target.closest('[data-i]');
    if (a) go(current() + Number(a.dataset.dir));
    if (d) go(Number(d.dataset.i));
  });
  mark();
}
