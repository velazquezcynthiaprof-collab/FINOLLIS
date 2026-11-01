# FINOLLIS · sitio web

Web de la marca (móvil y escritorio) con preventas, catálogo, la marca, suscripciones,
carrito → WhatsApp, selector Uruguay / Argentina y un panel para las administradoras.

## Páginas

| Archivo | Qué es |
|---|---|
| `index.html` | Inicio: preventas (carrusel, lo primero), portada, categorías, colección, novedades |
| `coleccion.html` | Colección activa con filtros Todo / Ropa / Accesorios |
| `producto.html?p=nombre` | Producto: fotos, talle, stock del país, preventa |
| `marca.html` | Quiénes somos (texto editable desde el panel) |
| `carrito.html` | Carrito: registra el pedido y lo envía por WhatsApp |
| `admin.html` | Panel de administradoras |

Nada del contenido está escrito en el HTML: productos, fotos, precios, stock, portada y textos
se cargan desde el panel.

## Panel de administradoras

- **Ventas**: los pedidos del carrito entran solos como *pendientes* (con número, fecha, país y nombre).
  Se pueden editar, **confirmar** (descuenta el stock del país) o **cancelar** (si estaba confirmada, el stock vuelve).
  También se pueden **ingresar ventas a mano** (Instagram, ferias, en persona).
- **Productos**: cargar, editar y eliminar. Precio UYU y ARS, talles con stock UY y AR, fotos, estado
  *Disponible / Preventa / Oculto*. Las preventas aparecen primero en el inicio, en un carrusel.
- **Portada y textos**: foto de portada y textos del inicio y de La marca.
- **Colecciones** y **Suscriptores** (con descarga CSV).
- **Historial**: cada cambio queda guardado con fecha, hora y qué administradora lo hizo.
  Productos, colecciones y ventas muestran además “creado / última modificación: fecha · quién”.

## Probarlo ahora (modo demo)

Sin configurar nada funciona con datos de ejemplo guardados solo en tu navegador.
En una terminal, dentro de esta carpeta:

```
py -m http.server 5500
```

y entrar a http://localhost:5500 (panel: http://localhost:5500/admin.html — en demo
cualquier email sirve y la parte antes de la @ se usa como nombre).

## Ponerlo en marcha de verdad (una sola vez)

### 1. Supabase (base de datos, login y fotos) — gratis
1. Crear cuenta en https://supabase.com y un proyecto nuevo (región São Paulo).
2. **SQL Editor** → pegar todo `supabase/schema.sql` → **Run**.
3. **Authentication → Users → Add user**: crear un usuario (email + contraseña) para cada administradora.
4. En el **SQL Editor**, darles permiso con el nombre que va a aparecer en el historial:
   ```sql
   insert into admins (user_id, name) select id, 'Cynthia' from auth.users where email = 'email-de-cynthia@gmail.com';
   insert into admins (user_id, name) select id, 'Nombre' from auth.users where email = 'email-de-ella@gmail.com';
   ```
5. **Project Settings → API**: copiar *Project URL* y *anon public key* en `js/config.js`.
   (La anon key es pública por diseño; la seguridad la dan las reglas del `schema.sql`.)

### 2. Datos de contacto
En `js/config.js`: WhatsApp de cada país, Instagram y email.

### 3. Publicar — gratis
Conectar este repositorio de GitHub a **Netlify** o **Vercel** (carpeta a publicar: `sitio`).
Cada vez que se sube un cambio a GitHub, la web se actualiza sola.

## Personalizar
- **Tipografía del logo**: Amsterdam Four (`fonts/AmsterdamFour.ttf`). Debajo dice “Hecho en UY” o “Hecho en AR” según el país elegido.
- **Colores y tipografías**: variables al principio de `css/styles.css`.
