import { getSettings } from './data.js';
import { renderChrome, newsletterBlock, bindSubscribeForms, img, esc, $ } from './ui.js';

renderChrome('marca');

const s = await getSettings();

$('#main').innerHTML = `
  <section class="wrap narrow brand-page">
    <p class="eyebrow">La marca</p>
    <h1>${esc(s.marca_title)}</h1>
    ${s.marca_image ? `<div class="cover">${img(s.marca_image, 'FINOLLIS')}</div>` : ''}
    ${s.marca_text.split(/\n\s*\n/).map(par => `<p>${esc(par)}</p>`).join('')}
    <div class="values">
      <div><h3>Artesanal</h3><p class="muted">Piezas cortadas y cosidas a mano, en tiradas cortas.</p></div>
      <div><h3>Delicado</h3><p class="muted">Telas naturales, bordados y terminaciones cuidadas.</p></div>
      <div><h3>Atemporal</h3><p class="muted">Prendas pensadas para durar y acompañarte.</p></div>
    </div>
  </section>
  ${newsletterBlock()}`;

bindSubscribeForms();
