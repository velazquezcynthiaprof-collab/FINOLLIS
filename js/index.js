import { getActiveCollection, listProducts, getSettings } from './data.js';
import {
  renderChrome, newsletterBlock, bindSubscribeForms, productCard, img, esc, $, presaleModal,
} from './ui.js';

renderChrome('inicio');

const [col, products, s] = await Promise.all([getActiveCollection(), listProducts(), getSettings()]);
const firstOf = cat => products.find(p => p.category === cat && p.images[0])?.images[0];
const presales = products.filter(p => p.status === 'preventa');
const inCollection = products.filter(p => col && p.collection_id === col.id && p.status !== 'preventa');
const cover = s.hero_image || col?.cover_url;

$('#main').innerHTML = `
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

  ${presales.length ? `
  <section class="wrap section" id="preventa">
    <div class="section-head"><h2>Preventa</h2><p class="muted small">Dejá tu email y te avisamos apenas salga.</p></div>
    <div class="grid">${presales.map(p => productCard(p)).join('')}</div>
  </section>` : ''}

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
    ${inCollection.length
      ? `<div class="grid">${inCollection.slice(0, 8).map(p => productCard(p, { withPrice: false })).join('')}</div>
         <p class="more"><a class="btn btn-inline" href="coleccion.html">Ver toda la colección</a></p>`
      : '<p class="empty">Pronto vas a ver nuestras prendas acá.</p>'}
  </section>

  ${newsletterBlock()}`;

bindSubscribeForms();

// Cartel de preventa: aparece al abrir la web (una vez por visita) o desde el menú "Preventa"
if (presales.length) {
  let seen = false;
  try { seen = sessionStorage.getItem('finollis_presale_seen'); sessionStorage.setItem('finollis_presale_seen', '1'); } catch {}
  if (!seen || location.hash === '#preventa') presaleModal(presales);
  window.addEventListener('hashchange', () => { if (location.hash === '#preventa') presaleModal(presales); });
}
