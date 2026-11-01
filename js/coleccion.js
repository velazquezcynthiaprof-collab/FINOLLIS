import { listCollections, listProducts } from './data.js';
import { renderChrome, newsletterBlock, bindSubscribeForms, productCard, img, esc, $ } from './ui.js';

renderChrome('coleccion');

const [cols, products] = await Promise.all([listCollections(), listProducts()]);
const params = new URLSearchParams(location.search);
let cat = ['ropa', 'accesorios'].includes(params.get('cat')) ? params.get('cat') : 'todo';

// Colecciones que tienen productos para mostrar; primero la activa
const withItems = cols.filter(c => products.some(p => p.collection_id === c.id && p.status !== 'preventa'))
  .sort((a, b) => b.active - a.active);
let col = withItems.find(c => c.id === params.get('c')) || withItems[0] || null;

function url() {
  const q = new URLSearchParams();
  if (col && col !== withItems[0]) q.set('c', col.id);
  if (cat !== 'todo') q.set('cat', cat);
  return `coleccion.html${q.size ? `?${q}` : ''}`;
}

function render() {
  if (!col) {
    $('#main').innerHTML = `<section class="wrap"><h1>Colección</h1>
      <p class="empty">Pronto vas a ver nuestra próxima colección acá.</p></section>${newsletterBlock()}`;
    return bindSubscribeForms();
  }
  $('#main').innerHTML = `
    <section class="wrap">
      ${withItems.length > 1 ? `
        <nav class="col-switch" aria-label="Colecciones">
          ${withItems.map(c => `<button type="button" data-col="${esc(c.id)}" class="${c === col ? 'on' : ''}">${esc(c.name)}</button>`).join('')}
        </nav>` : ''}
      <h1>${esc(col.name)}</h1>
      <div class="cover">${img(col.cover_url, col.name, '[Foto de portada]')}</div>
      <p class="muted">${esc(col.description)}</p>
      <div class="filters" role="group" aria-label="Filtrar por categoría">
        ${[['todo', 'Todo'], ['ropa', 'Ropa'], ['accesorios', 'Accesorios']]
          .map(([k, l]) => `<button type="button" data-cat="${k}">${l}</button>`).join('')}
      </div>
      <div id="grid"></div>
    </section>
    ${newsletterBlock()}`;
  draw();
  bindSubscribeForms();
}

function draw() {
  document.querySelectorAll('[data-cat]').forEach(b => b.classList.toggle('on', b.dataset.cat === cat));
  // Solo productos de esta colección (los que no tienen colección no aparecen acá)
  const list = products.filter(p => p.collection_id === col.id && p.status !== 'preventa' && (cat === 'todo' || p.category === cat));
  $('#grid').innerHTML = list.length
    ? `<div class="grid">${list.map(p => productCard(p)).join('')}</div>`
    : '<p class="empty">No hay productos en esta categoría por ahora.</p>';
}

$('#main').addEventListener('click', e => {
  const b = e.target.closest('[data-cat]');
  const c = e.target.closest('[data-col]');
  if (b) { cat = b.dataset.cat; draw(); }
  if (c) { col = withItems.find(x => x.id === c.dataset.col); render(); }
  if (b || c) history.replaceState(null, '', url());
});

render();
