# Candidata para Lurrama — 2 de noviembre de 2026

Estado: **preparación y pruebas; no se declara estable ni se ha desplegado**. Objetivo de demostración: 7 de noviembre. Base auditada: `main` en `98b3aa9`. Rama de trabajo: `fix/lurrama-2026-readiness`.

## Código y ramas

Se descargaron las 29 ramas y se comparó su divergencia con main. Las ramas de mercados, reservas, aprobación, fotografías y cancelaciones ya tienen su implementación incorporada. `feature/markets-fairs` coincide con main. `feature/producer-dashboard` queda detrás de main. No había PR abiertas durante la consulta.

`design/producer-activity-panel` tenía un único commit pendiente (`36ac05d`), sin divergencia: se ha integrado su contenido en esta candidata. Las ramas antiguas de correcciones no se fusionan de nuevo: sus funciones ya están en main, incluidas la recuperación de cesta tras identificación y las cancelaciones. La rama de preview conserva un commit de documentación sin cambios de código.

La web publicada se revisó en navegador: carga catálogo real, panel anterior y calendario de noviembre. Una sesión ya abierta permitió consultar el panel sin crear usuarios ni modificar registros. Esto no prueba el recorrido de dos cuentas distintas.

## Cambios de la candidata

1. **Fotografía e IA:** cámara trasera mediante selector nativo `capture=environment`, galería independiente, misma compresión y eliminación de metadatos. Vista previa, repetición, retirada y alternativa manual. No se sustituye el sistema de fotos existente.
2. **Google Gemini:** servicio privado `/api/identify-product`, cliente oficial con versión fija, identidad verificada contra el Auth de UZTA y aprobación/propiedad de tienda comprobadas antes de enviar la foto. Solo acepta imagen optimizada, tienda e idioma. Devuelve exclusivamente nombre, categoría y descripción; rechaza campos adicionales, categorías inválidas y resultados vacíos. Las sugerencias se aceptan explícitamente y siguen siendo editables. No publica ni escribe en la base. Precio y stock de productos nuevos empiezan vacíos y deben introducirse manualmente.
3. **Panel móvil:** actividad, productos, reservas, mercados propios y tareas; sin métricas inventadas de mensajes o visitas. Se reutilizan los formularios, pedidos y participaciones vigentes. Los datos de demostración no consultan mercados de producción.
4. **Mercados existentes:** Lurrama 2026 recontrastado con el organizador: 6–8 de noviembre, salón 10:00–19:00, Halle d’Iraty, rue de Pitchot, Biarritz. El archivo de referencia queda actualizado. **Todavía no se ha actualizado ese registro en Supabase.** No hay nuevas ferias, modalidades de recogida ni productores ficticios. Las coordenadas quedan vacías hasta verificar un punto fiable.
5. **Idiomas y verificación:** nuevos textos en español, francés, inglés y euskara; aviso de envío voluntario de foto a Google y explicación del tratamiento técnico en la información de privacidad. Revisión lingüística nativa pendiente. Se corrigen pruebas que esperaban el antiguo perfil, una prueba aislada sin contexto de cabecera y el montaje SQL que omitía aprobación de productores pese a depender de ella los mercados. El control de formato conserva los finales de línea de Windows.

## Evidencias y límites

| Comprobación | Resultado observado |
|---|---|
| TypeScript y compilación | Correctos; persiste aviso de paquete principal superior a 500 kB. No equivale a medición de rendimiento en Android. |
| Interfaz y lógica | 254 pruebas correctas; incluye el formulario completo, conservación de precio/stock al aceptar y editar sugerencias, repetición de foto e integración del panel. |
| Servicio de IA | 12 pruebas aisladas con proveedor simulado: autorización, propiedad, límites y salida estricta. Google real pendiente. |
| Adaptadores HTTP | 16 pruebas correctas. |
| Base de datos nueva | 40 controles correctos con todas las migraciones en PostgreSQL desechable. |
| Flujo adaptador + SQL | 38 controles correctos con compradores y vendedores separados, únicamente en base aislada. |
| Cancelaciones | 37 controles SQL y 15 carreras reales con sesiones PostgreSQL simultáneas, correctos. |
| Mercados | 40 controles SQL y 9 carreras reales con sesiones simultáneas, correctos. |
| API pública de UZTA | Catálogo accesible, contrato del adaptador válido, perfiles privados y ejecución anónima de reservas rechazados. No se crearon datos. |
| Dependencias de producción | `npm audit --omit=dev`: cero vulnerabilidades conocidas en la consulta realizada. |
| Navegador | Publicación manual con imagen de ejemplo en demostración local, guardado y actualización del contador; panel a 390 px sin desbordamiento horizontal ni errores de consola observados. No es una prueba de cámara Android física. |

La consulta pública actual devuelve **67 mercados, 71 reglas, 19 mercados con coordenadas, 21 reglas sin horario y una participación**. Difiere del recuento histórico de la documentación. Los mercados con ubicación u horario pendientes no se consideran completos. No se han rellenado datos mediante aproximaciones ni inscrito productores en nombre de terceros.

## Bloqueos para declarar estable

- La rama está subida a `uztaapp/Uzta`. No se pudo abrir la PR en borrador: el conector devuelve 403 y GitHub rechaza la sesión del navegador con «must be a collaborator». La comparación de la rama sigue disponible para revisión. No se modificaron permisos ni se fusionó main.
- El propietario tiene una clave de Gemini pero aún falta configurarla. No se ha recibido ni guardado en Git ni en el chat.
- El conector Supabase actual no ofrece el proyecto autorizado `abgysktjctrxfkcejjwu`. No se han podido contrastar directamente políticas, avisos de seguridad ni registros privados de ese proyecto.
- El conector Vercel rechaza el equipo autorizado `uzta1` con 403; el intento de generar enlace de autorización devuelve 404. Falta una conexión con acceso a ese equipo. No se usan otros equipos como alternativa.
- Pendientes: Gemini real con fotografías representativas y ambiguas, Android físico (navegador y aplicación instalada si existe), permisos/cancelación del selector, conexión lenta, publicación y reserva entre dos cuentas reales de prueba, cancelación/recogida y stock final en esas cuentas.
- La actualización preparada de Lurrama necesita editar el registro existente, conservando participaciones, reglas ajenas e históricos. No usar la importación masiva para duplicarlo. Los demás horarios y puntos pendientes requieren contraste individual.
- Antes de habilitar IA en producción, comprobar límites/cuotas de la cuenta Google y límites de peticiones del servicio en el alojamiento. La autorización por productor no sustituye un límite de gasto.

## Configuración y salida segura

Para una prueba local, copiar `.env.example` a `.env.local` (ignorado por Git), introducir la clave **solo en ese archivo** y el modelo habilitado en la cuenta; arrancar con `npm run dev:ai`. `GEMINI_API_KEY` y `GEMINI_MODEL` son variables del servidor: nunca usar prefijo `VITE_`. El cliente recibe únicamente la sugerencia validada. Sin configuración, el servicio devuelve 503 y la publicación manual permanece disponible.

Para una preview de Vercel, configurar esos secretos en el proyecto y entorno correcto, revisar el acceso y probar el endpoint. La autenticación existente restringe sus retornos a la web publicada y localhost; no se amplía automáticamente a cualquier dominio preview. La ruta nueva y su configuración Vercel siguen pendientes de prueba en el alojamiento.

Solo después de superar los recorridos anteriores se preparará una propuesta concreta de despliegue con commit, resultados y recuperación, y se solicitará la autorización de producción. No hay migraciones nuevas ni cambios destructivos de base de datos en esta candidata. Recuperación del código: promover el despliegue previo desde Vercel, previa autorización; los datos y reservas no se restauran ni borran automáticamente.

Fuentes: [Lurrama, información práctica](https://www.lurrama.org/index.php/fr/infos-pratiques/), [dirección pública de Halle d’Iraty](https://www.destination-biarritz.fr/congres-et-evenements/espaces-congres-expositions-spectacles/la-halle-diraty/), [Google, imágenes](https://aistudio.google.com/docs/image-understanding), [Google, salida estructurada](https://aistudio.google.com/docs/structured-output), [Vercel Functions](https://vercel.com/docs/functions/runtimes/node-js), [Supabase, verificación del usuario](https://supabase.com/docs/reference/javascript/auth-getuser).
