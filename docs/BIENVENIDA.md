# Bienvenida de primera visita

Implementada el 13 de noviembre de 2026.

Se muestra antes de interactuar con la app en la primera visita del navegador.
Cuatro pantallas permiten descubrir una granja del catálogo, probar favoritos,
ajustar cantidades viendo el total y elegir una franja para simular una reserva.
La portada usa la foto de la granja y un producto del catálogo. Si aún no hay
catálogo disponible, hay un ejemplo local de respaldo, identificado como prueba.
Los controles solo modifican el estado de esta guía: no llaman a comandos de la
app ni modifican favoritos, cesta, stock, reservas o cuenta reales.
Los textos destacan el trato directo, la elección del horario y el pago al recoger.
La fecha simulada es siempre mañana en Europe/Madrid; se actualiza al recuperar
la visibilidad y cada minuto si la guía permanece abierta. Las franjas se marcan
como ejemplos y no representan disponibilidad reservable del catálogo.
La recogida directa es la principal; el mercado es una alternativa si el productor
la ofrece. Se explica el acceso a la cuenta al confirmar y el pago al recoger.

Se puede avanzar, retroceder, saltar o cerrar con Escape. Terminar o saltar guarda
`uzta.welcome.v1 = seen` en localStorage, con sessionStorage como alternativa.
Si ambos almacenamientos están bloqueados, se descarta durante la sesión actual
de la app, pero puede reaparecer al recargar.

La guía vuelve a abrirse desde «Cómo funciona UZTA» en el acceso o desde la ayuda
del perfil. Usa un diálogo modal nativo que mantiene el teclado dentro y bloquea
la interacción de fondo. Admite español, francés, euskera e inglés y el selector
de idioma activo. El contenido puede desplazarse en pantallas pequeñas mientras
los botones permanecen disponibles.

Archivos: `src/components/welcome-guide.tsx`, `welcome-demo.tsx`, sus estilos y
el test de la guía; `src/lib/welcome.ts`, `welcome-labels.ts` y
`welcome-journey-labels.ts`.

El usuario ha proporcionado un logo horizontal con solo las letras UZTA:
`public/brand/logo-wordmark.png`. Se usa directamente, sin «IPARRALDEA» ni el
dibujo de la granja, en la cabecera de esta guía. La portada utiliza fotos del
catálogo y conserva una ilustración como alternativa sin catálogo. El pack completo está en
`docs/referencias/uzta-pack-marca.png` como referencia visual, no como instrucción
para rediseñar otras pantallas.

La interfaz aprobada de Inicio se conserva.
