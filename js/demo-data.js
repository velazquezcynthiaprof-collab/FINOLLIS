// Datos de ejemplo para el MODO DEMO (sin fotos: se ven los recuadros de placeholder).
// Cuando se configura Supabase esto no se usa.
const col = 'c0000000-0000-4000-8000-000000000001';
const now = '2026-10-01T00:00:00Z';

const products = [
  ['p1', 'monarca',  'Monarca',  'ropa',       'Blusa de lino con bordado floral', 2490, 52000, 'disponible'],
  ['p2', 'morpho',   'Morpho',   'ropa',       'Bombacha de algodón con volados',  1890, 39000, 'disponible'],
  ['p3', 'malaquita','Malaquita','ropa',       'Camisa amplia color chocolate',    2290, 48000, 'preventa'],
  ['p4', 'delirio',  'Delirio',  'accesorios', 'Medias de encaje',                  590, 12000, 'disponible'],
  ['p5', 'aurora',   'Aurora',   'ropa',       'Vestido largo de gasa',            3490, 72000, 'preventa'],
];

export const DEMO_SEED = {
  collections: [{
    id: col, name: 'Jardín de otoño', active: true, cover_url: '', created_at: now,
    description: 'Prendas livianas y románticas, hechas a mano en pequeñas tandas.',
  }],
  products: products.map(([id, slug, name, category, short_desc, price_uy, price_ar, status], i) => ({
    id, slug, name, category, short_desc, price_uy, price_ar, status,
    description: `${short_desc}. Confeccionada artesanalmente en Uruguay. Cada pieza puede tener pequeñas variaciones que la hacen única.`,
    launch_date: status === 'preventa' ? (id === 'p5' ? '1 de diciembre' : '15 de noviembre') : '',
    images: [], collection_id: col, sort: i, created_at: now, created_by: 'Demo', updated_at: now, updated_by: 'Demo',
  })),
  variants: [
    { id: 'v1', product_id: 'p1', name: 'S', stock_uy: 3, stock_ar: 0, sort: 0 },
    { id: 'v2', product_id: 'p1', name: 'M', stock_uy: 2, stock_ar: 1, sort: 1 },
    { id: 'v3', product_id: 'p1', name: 'L', stock_uy: 0, stock_ar: 2, sort: 2 },
    { id: 'v4', product_id: 'p2', name: 'Único', stock_uy: 4, stock_ar: 0, sort: 0 },
    { id: 'v5', product_id: 'p3', name: 'Único', stock_uy: 0, stock_ar: 0, sort: 0 },
    { id: 'v6', product_id: 'p4', name: 'Único', stock_uy: 6, stock_ar: 3, sort: 0 },
    { id: 'v7', product_id: 'p5', name: 'Único', stock_uy: 0, stock_ar: 0, sort: 0 },
  ],
  subscribers: [],
  orders: [],
  settings: {},
  activity: [],
};
