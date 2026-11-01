import { getActiveCollection, listProducts } from './data.js';
import { renderChrome, newsletterBlock, bindSubscribeForms, productCard, img, esc, $ } from './ui.js';

renderChrome('coleccion');

const [col, products] = await Promise.all([getActiveCollection(), listProducts()]);
const params = new URLSearchParams(location.search);
let cat = ['ropa', 'accesorios'].includes(params.get('cat')) ? params.get('cat') : 'todo';

// La colección activa primero; los productos sin colección también se muestran
const ordered = [...products].sort((a, b) => (b.collection_id === col?.id) - (a.collection_id === col?.id));

$('#main').innerHTML = `
  <section class="wrap">
    <h1>${esc(col?.name || 'Colección')}</h1>
    ${col ? `<div class="cover">${img(col.cover_url, col.name, '[Foto de portada]')}</div>
    <p class="muted">${esc(col.description)}</p>` : ''}
    <div class="filters" role="group" aria-label="Filtrar por categoría">
      ${[['todo', 'Todo'], ['ropa', 'Ropa'], ['accesorios', 'Accesorios']]
        .map(([k, l]) => `<button type="button" data-cat="${k}">${l}</button>`).join('')}
    </div>
    <div id="grid"></div>
  </section>
  ${newsletterBlock()}`;

function draw() {
  document.querySelectorAll('[data-cat]').forEach(b => b.classList.toggle('on', b.dataset.cat === cat));
  const list = ordered.filter(p => cat === 'todo' || p.category === cat);
  $('#grid').innerHTML = list.length
    ? `<div class="grid">${list.map(p => productCard(p)).join('')}</div>`
    : '<p class="empty">No hay productos en esta categoría por ahora.</p>';
}

$('.filters').addEventListener('click', e => {
  const b = e.target.closest('[data-cat]');
  if (!b) return;
  cat = b.dataset.cat;
  history.replaceState(null, '', cat === 'todo' ? 'coleccion.html' : `coleccion.html?cat=${cat}`);
  draw();
});

draw();
bindSubscribeForms();
