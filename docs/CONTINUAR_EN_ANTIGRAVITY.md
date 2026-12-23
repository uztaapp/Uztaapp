# Traspaso de UZTA a Antigravity

**Actualizado:** 8 de diciembre de 2026

**Código de referencia:** `5b18c9c` — `feat: clarify pending notifications`

**Rama de trabajo:** `diseno/uzta-actual`

## Qué es UZTA

UZTA es una aplicación web móvil para encontrar productores locales, conocer su
surtido, reservar directamente con ellos y acordar la recogida. El productor y
la recogida directa son el centro del producto; los mercados son una alternativa
cuando el productor los ofrece. El pago se realiza al recoger. No hay pago en
línea ni servicio de reparto.

La aplicación tiene recorridos de comprador y de vendedor, catálogo público,
cuentas, reservas, disponibilidad/stock, productos, horarios comunes de
recogida, notificaciones, favoritos, mercados, reseñas, mapa y una guía visual
para nuevas personas. La base es Supabase, el alojamiento es Vercel.

## Repositorio y ramas

- GitHub: [`uztaapp/Uzta`](https://github.com/uztaapp/Uzta.git)
- Rama a continuar: `diseno/uzta-actual`
- `main`: diseño actual publicado; sincronizado con la rama de trabajo al
  commit `5b18c9c` en la última publicación comprobada.
- `backup/diseno-anterior-2026-11-12`: respaldo del diseño anterior; no editar.
- `fix/lurrama-2026-readiness`: rama histórica divergente; no usar como base.

Al preparar el entorno, hacer `git fetch origin`, comprobar `git status` y
trabajar en `diseno/uzta-actual`. La copia local anterior tenía `main` un commit
por detrás de `origin/main`, así que no confiar en una rama local desactualizada.
No reescribir historia ni fusionar ramas históricas sin indicación del usuario.

## Arrancar el proyecto

Tecnologías: React 19, TypeScript, Vite 8, TanStack Router, Leaflet,
Supabase JS y Vitest. Requisitos declarados: Node 24 y npm 11.

```powershell
npm ci
npm run dev
```

Abrir `http://127.0.0.1:5178/`. Para detener el servidor, Ctrl+C. El repositorio
contiene `Iniciar UZTA.cmd` para Windows. No cierres otros procesos si el puerto
ya está ocupado; puede haber una instancia que el usuario esté usando.

Comprobaciones habituales:

```powershell
npm run build
npm test -- --maxWorkers=2
npm run test:db
npm run test:adapter
npm run check:isolation
npm run format:check
```

La última comprobación del commit `5b18c9c` fue `npm run build` y las 11 pruebas
de `src/components/notification-bell.test.tsx`, ambas correctas. El build aún
avisa de un bundle JavaScript grande y de imports dinámicos ineficaces; no
bloquea la compilación. No afirmar que esos avisos se hayan resuelto.

## Decisiones de producto y diseño que hay que conservar

- El catálogo da prioridad a las granjas/personas productoras. El mapa y la
  lista muestran el mismo catálogo; los mercados no deben desplazar a los
  productores como foco principal.
- Inicio: hero breve, zona/localidad, carrusel horizontal de productores y
  productos disponibles. El carrusel se recorre con el dedo. Las tarjetas de
  Inicio deben mantener geometría fija: variar cantidades no puede mover el
  corazón, la foto, el título, el precio ni el botón. Probar 320 y 390 px si se
  toca esa pantalla.
- No quitar el wordmark verde/naranja «UZTA» ni restaurar «Iparraldea» en el
  logo. El archivo de marca es `public/brand/logo-wordmark.png`; referencias en
  `docs/referencias/`.
- Mantener una cabecera común con logo UZTA, favoritos, notificaciones e idioma.
  Productores/Mapa es la excepción: mapa a pantalla completa, controles propios
  y navegación inferior. En el perfil del vendedor, sin foto de productor en la
  cabecera.
- Selector de idioma persistente en español, francés, inglés y euskera. Conservar
  el idioma original de nombres y descripciones con `OriginalText`.
- Ficha de productor: nombre como título principal; información de recogida y
  pago antes del surtido; franjas claras; mapa exacto bajo la ubicación cuando
  el tipo de vendedor permite publicarlo. Los horarios de apertura del productor
  son comunes a sus productos, no independientes por artículo.
- Cesta: productos agrupados por productor, cantidades/stock y recogida por
  reserva. El comprador elige una franja. Sin pago en línea.
- Alta de producto: primero se ve el formulario; foto/cámara/archivo se eligen
  expresamente. No abrir la cámara automáticamente. El editor usa el estilo
  visual de UZTA, no controles genéricos.
- Fotos de tareas del productor: proporción cuadrada, suficientemente grandes
  para reconocer el producto sin alargar la fila.
- Las observaciones de auditoría que aún no se hayan implementado son
  propuestas; comprobar el código actual y no convertir una recomendación
  comercial en comportamiento nuevo sin acordarlo con el usuario.

## Modelo y límites importantes

- Productor/vendedor es quien publica productos; sus datos de recogida y tienda
  viven asociados a su cuenta. Comprueba el modelo actual antes de alterar la
  relación entre cuentas, tiendas, productos y pedidos.
- Reserva = fecha/franja seleccionada, líneas y precios guardados, datos del
  productor y estado. Estados usados: `Pendiente`, `Completado`, `Cancelado`.
  Un cambio de horario posterior no debe reescribir la recogida de una reserva
  ya creada.
- La aplicación mantiene cuenta, catálogo, cesta y pedidos aislados por usuario.
  No mostrar reservas o recogidas de otra persona en su perfil.
- Fotografías de Storage usan URLs firmadas. Si una firma expira, se intenta
  renovarla una vez y luego se muestra un placeholder entendible.
- Existe caché del último catálogo para lectura sin conexión; no habilitar
  compras/acciones que requieren red si no se pueden completar de forma segura.
- El onboarding es una guía visual interactiva que simula un pedido sin cambiar
  stock, favoritos, cuenta ni reservas reales. Se puede volver a abrir desde la
  ayuda.
- Las notificaciones distinguen «Tus compras» y «Tu tienda», muestran contexto
  útil de la reserva y el estado actual, y separan abrir de marcar como leído.
  Marcar leído no cambia el estado ni modifica la reserva.

### Datos reales y pruebas

La auditoría autorizada dejó una reserva de prueba de 1 lechuga por 2 € en estado
Completado y redujo el stock correspondiente de 120 a 119. Permanece en el
historial real y no se debe borrar, duplicar ni reponer artificialmente. No
crear nuevas reservas, publicar productos, cambiar horarios reales ni modificar
stock de Supabase durante pruebas sin autorización expresa. Preferir Vitest,
fixtures locales y PostgreSQL desechable.

## Mapa del código

- Rutas y cabeceras: `src/router.tsx`, `src/components/app-header.tsx`,
  `src/components/navigation-origin.tsx`.
- Inicio: `src/pages/inicio.tsx` y `inicio.css`.
- Productores/mapa: `src/pages/explorar.tsx` y `explorar.css`.
- Ficha: `src/pages/productor.tsx` y `productor.css`.
- Cesta y reserva: `src/pages/cesta.tsx`, `src/lib/booking-labels.ts`,
  `src/lib/pickup-calendar.ts`.
- Pedidos y entrega/QR: `src/pages/pedidos.tsx`,
  `src/components/reservation-qr.tsx`.
- Perfil y panel vendedor: `src/pages/perfil.tsx`, `src/pages/gestion.tsx`,
  `src/components/producer-dashboard.tsx`.
- Productos y fotos: `src/components/product-editor-dialog.tsx`,
  `src/components/product-photo-editor.tsx`, `src/components/presentation.tsx`.
- Horario semanal: `src/components/opening-hours.tsx`, `src/lib/opening-hours.ts`.
- Avisos: `src/components/notification-bell.tsx`,
  `src/components/notification-bell.css`, `src/lib/notification-labels.ts`.
- Bienvenida: `src/components/welcome-guide.tsx`, `welcome-demo.tsx` y
  `docs/BIENVENIDA.md`.
- Integración de cuenta/datos: `src/cloud-provider.tsx`, `src/lib/cloud-data.ts`,
  `src/lib/cloud-client.ts`, `src/lib/local-model.ts`.

## Servicios y seguridad

Usar solo los recursos UZTA ya autorizados:

- Supabase ref `abgysktjctrxfkcejjwu` (`eu-west-1`). Config pública en
  `config/uzta-cloud.public.json`; contiene una clave publicable, no una clave
  `service_role`.
- Vercel proyecto `uzta`, equipo `uzta1` (`team_XJRMq1o5ddhNRBAfLXOyZD6d`).
- Sitio `https://uzta-nu.vercel.app/`.

No usar proyectos, cuentas, bases de datos o equipos anteriores. No copiar
tokens, contraseñas ni claves desde `.env.local`; nunca guardarlos en Git,
documentación o mensajes. `GEMINI_API_KEY` (si se prueba identificación de
productos con IA) es exclusivamente variable de servidor; `.env.local` está
ignorado por Git.

Hay migraciones que se aplicaron desde el panel de Supabase, y el historial de
migraciones CLI requiere reconciliación. Antes de cualquier operación real,
leer `AGENTS.md`, `docs/SUPABASE-REAL.md` y las migraciones relevantes; verificar
el esquema y no ejecutar `db push`, `db reset` o una migración a ciegas.

Git está conectado al proyecto y el push a `main` inicia la publicación asociada.
Tras publicar, comprobar el estado del despliegue en Vercel y la web; un push por
sí solo no demuestra que la publicación haya terminado.

## Auditoría y tareas por decidir

La revisión como comprador y productor/vendedor encontró estas fricciones que
conviene volver a comprobar en el código actual:

1. Permitir conocer fechas/franjas disponibles antes de pedir iniciar sesión.
2. Dar un paso de revisión consistente al reservar a más de un productor.
3. Explicar y resolver junto al aviso los casos en que un productor no tiene
   franjas válidas para la cesta.
4. Mejorar la claridad del estado «Pendiente» y ofrecer instrucciones seguras
   para recogidas privadas sin publicar domicilios.
5. Mejorar vacíos de búsqueda, etiquetas cuando un productor aún no tiene
   valoraciones, validación del código QR y métricas que incluyen cancelaciones.

Estas son recomendaciones, no requisitos aprobados. El informe detallado,
capturas y datos de auditoría están en la copia local, fuera de GitHub; no
dependas de esos archivos para continuar ni los publiques en bloque. Confirma
que las fricciones siguen vigentes antes de empezar cada cambio.

En la revisión autorizada se completó una compra real de prueba hasta el QR y
marcado de entrega; no hubo pago online. También se revisaron dos cuentas,
horarios, alta de producto, errores/carga, caché offline, idioma y renovación
de una URL de imagen expirada. La cámara física Android, Play Store, recuperación
de contraseña y recepción de correo siguen sin verificarse en dispositivo/cuenta
real. No crear pedidos de prueba nuevos ni cambiar datos reales para repetir la
auditoría.

## Documentación y cautelas

Leer primero `AGENTS.md` y este archivo. La documentación más antigua
(`README.md`, `docs/ESTADO.md`, notas de octubre) conserva decisiones y
antecedentes, pero algunas secciones contradicen el estado actual de Auth,
Supabase, GitHub y publicación. Contrastar las afirmaciones con el código,
`config/uzta-cloud.public.json`, los despliegues actuales y las notas de auditoría.

Hay archivos y carpetas locales sin versionar que no forman parte del producto;
revisar `git status` y no borrarlos ni incluirlos en un commit automáticamente.
El usuario retiró Ruflo de forma permanente: no instalarlo, invocarlo,
reconfigurarlo ni recuperar `claude-flow`. No crear un ZIP salvo que el usuario
lo pida de nuevo.

Al iniciar una tarea nueva: comunicar brevemente qué se va a revisar, conservar
lo que ya aprobó el usuario, hacer cambios acotados, validar el flujo afectado,
y explicar los archivos, comprobaciones y límites. No ejecutar pruebas ajenas al
cambio si no hacen falta.
