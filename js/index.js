import { listCollections, listProducts, getSettings, heroSlides } from './data.js';
import {
  renderChrome, newsletterBlock, bindSubscribeForms, productCard, img, esc, $, presaleModal,
} from './ui.js';

renderChrome('inicio');

const [cols, products, s] = await Promise.all([listCollections(), listProducts(), getSettings()]);
const col = cols.find(c => c.active) || cols[0] || null;
const firstOf = cat => products.find(p => p.category === cat && p.images[0])?.images[0];
const presales = products.filter(p => p.status === 'preventa');
const inCollection = products.filter(p => col && p.collection_id === col.id);

// Portada: varias fotos que pasan solas. Cada una puede tener su propio título/texto;
// si no, usa el texto común.
let slides = heroSlides(s);
if (!slides.length && col?.cover_url) slides = [{ url: col.cover_url }];
const textOf = sl => ({ title: sl?.title || s.hero_title, text: sl?.text || s.hero_text });

$('#main').innerHTML = `
  <section class="hero ${slides.length ? 'has-img' : ''}" aria-roledescription="carrusel" aria-label="Portada">
    <div class="hero-media">
      ${slides.length
        ? slides.map((sl, i) => `<img class="hero-slide ${i ? '' : 'on'}" src="${esc(sl.url)}" alt="" ${i ? 'loading="lazy"' : ''}>`).join('')
        : '<div class="ph hero-slide on">[Foto de portada]</div>'}
    </div>
    <div class="hero-text">
      <div class="wrap">
        <p class="eyebrow">${esc(s.hero_eyebrow)}</p>
        <div class="hero-copy" aria-live="polite">
          <h1>${esc(textOf(slides[0]).title)}</h1>
          <p>${esc(textOf(slides[0]).text)}</p>
        </div>
        <a class="btn" href="coleccion.html">${esc(s.hero_button)}</a>
        ${slides.length > 1 ? `<div class="hero-dots">${slides.map((_, i) =>
          `<button type="button" data-slide="${i}" class="${i ? '' : 'on'}" aria-label="Foto ${i + 1}"></button>`).join('')}</div>` : ''}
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

// Rotación de la portada (cada 6 s; se frena si la persona prefiere menos movimiento)
if (slides.length > 1) {
  const imgs = [...document.querySelectorAll('.hero-slide')];
  const dots = [...document.querySelectorAll('.hero-dots button')];
  const copy = $('.hero-copy');
  let cur = 0, timer = null;
  const show = i => {
    const prev = textOf(slides[cur]), next = textOf(slides[i]);
    cur = i;
    imgs.forEach((el, k) => el.classList.toggle('on', k === i));
    dots.forEach((el, k) => el.classList.toggle('on', k === i));
    if (prev.title !== next.title || prev.text !== next.text) {
      copy.classList.add('fade');
      setTimeout(() => {
        copy.querySelector('h1').textContent = next.title;
        copy.querySelector('p').textContent = next.text;
        copy.classList.remove('fade');
      }, 350);
    }
  };
  const start = () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    clearInterval(timer);
    timer = setInterval(() => show((cur + 1) % slides.length), 6000);
  };
  $('.hero-dots').addEventListener('click', e => {
    const b = e.target.closest('[data-slide]');
    if (b) { show(Number(b.dataset.slide)); start(); }
  });
  document.addEventListener('visibilitychange', () => (document.hidden ? clearInterval(timer) : start()));
  start();
}

// Cartel de preventa: aparece al abrir la web (una vez por visita) o desde el menú "Preventa"
if (presales.length) {
  let seen = false;
  try { seen = sessionStorage.getItem('finollis_presale_seen'); sessionStorage.setItem('finollis_presale_seen', '1'); } catch {}
  if (!seen || location.hash === '#preventa') presaleModal(presales, cols);
  window.addEventListener('hashchange', () => { if (location.hash === '#preventa') presaleModal(presales, cols); });
}
