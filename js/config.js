// =========================================================
// Configuración de FINOLLIS — lo único que hay que editar
// =========================================================

export const CONFIG = {
  // Supabase → Project Settings → API. Si quedan vacíos, el sitio funciona en
  // MODO DEMO: datos de ejemplo guardados solo en este navegador.
  supabaseUrl: '',
  supabaseAnonKey: '',

  // Contacto por país: el pedido del carrito se envía a este WhatsApp
  // (formato internacional, solo números: 598 Uruguay, 54 9 Argentina).
  countries: {
    UY: { name: 'Uruguay',   currency: 'UYU', whatsapp: '59800000000' },
    AR: { name: 'Argentina', currency: 'ARS', whatsapp: '5490000000000' },
  },

  instagram: 'finollis_indumentaria',
  email: 'finoliuy@gmail.com',
};
