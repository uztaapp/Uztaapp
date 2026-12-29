# Instalador consolidado del panel `/admin` de UZTA

## Qué es este archivo
`supabase/installers/admin_panel_install.sql` reúne en **una única transacción atómica** (`BEGIN ... COMMIT`):

1. **Pre-comprobaciones estrictas (Paso 0):** verifica esquema `uzta_private`, privilegio `USAGE` de `authenticated`, `uzta_private.commission_is_admin()`, `uzta_private.commission_admins`, `auth.users`, las 13 tablas prerrequisito, todas las columnas críticas y base, `commission_config` (`singleton = true`, `rate_bps = 0`, `commercial_reviewed = false`) y **cero colisiones** con los objetos a crear.
2. **Dependencia aislada (Paso 1):** únicamente la tabla `uzta_private.stock_restoration_overflow` (líneas **168–180** exactas de `supabase/migrations/20261226110000_seller_applications_m1.sql`), con `ENABLE ROW LEVEL SECURITY` y `REVOKE ALL FROM public, anon, authenticated`.
   - **No** ejecuta el resto de `20261226110000_seller_applications_m1.sql`.
   - **No** modifica solicitudes, pedidos, cancelaciones ni activa `sellerApplicationsV2Ready` ni `marketsReady`.
3. **Las 8 migraciones administrativas (Pasos 2–9), incluidas de forma literal (verbatim) en orden de dependencias:**
   - `20261227150000_admin_panel_core.sql`
   - `20261227160000_admin_producers.sql`
   - `20261228100000_admin_dashboard.sql`
   - `20261228110000_admin_producers_v2.sql`
   - `20261228120000_admin_catalog_orders_v1.sql`
   - `20261228130000_admin_customers_finance_v1.sql`
   - `20261228140000_admin_reviews_incidents_v1.sql`
   - `20261228150000_admin_reports_v1.sql`
4. **Comprobaciones de integridad y prueba real en solo lectura (Paso 10):**
   - Exactamente **29** RPC públicas `SECURITY INVOKER` (`search_path = ''`, sin `EXECUTE` para `anon`/`PUBLIC`, con `EXECUTE` para `authenticated`).
   - Exactamente **29** RPC privadas `SECURITY DEFINER` (`search_path = ''`, sin `EXECUTE` para `anon`/`PUBLIC`, con `EXECUTE` para `authenticated`).
   - Exactamente **5** helpers/triggers internos (`search_path = ''`, sin `EXECUTE` para `anon`/`authenticated`/`PUBLIC`).
   - Exactamente **5** tablas privadas en `uzta_private` (`stock_restoration_overflow`, `admin_audit_log`, `admin_expenses`, `admin_report_counters`, `admin_report_documents`) con RLS activo y cero privilegios para `anon`/`authenticated`/`PUBLIC`.
   - Exactamente **6** triggers append-only / de inmutabilidad.
   - `uzta_private.commission_config` sigue en `rate_bps = 0` y `commercial_reviewed = false`.
   - Ejecución en solo lectura de `operations_history`, `producer_statement` (si existe al menos un productor en `public.uzta_producers`), `uzta_admin_list_incidents` y `uzta_admin_dashboard` con `stock_restoration_overflow` vacía (`0` filas).

Tamaño aproximado: ~324 KB (~8.995 líneas). **No sobrescribe ni elimina objetos existentes** y **no modifica datos comerciales**.

---

## Cómo ejecutarlo en Supabase producción (`abgysktjctrxfkcejjwu`)

1. Abre el proyecto **`abgysktjctrxfkcejjwu`** en el Dashboard de Supabase.
2. Ve a **SQL Editor** → **New query**.
3. Copia **íntegramente** el contenido de `supabase/installers/admin_panel_install.sql` y pégalo en el editor (o usa `psql` contra la conexión directa del proyecto si prefieres evitar copiar un script de ~324 KB en el navegador).
4. Pulsa **Run**.

> Al estar todo dentro de un único `BEGIN; ... COMMIT;`, si ocurre cualquier error en el Paso 0, en cualquiera de las 8 migraciones o en el Paso 10, PostgreSQL revierte la transacción entera (**rollback automático**) y la base de datos queda exactamente igual que antes.

---

## Resultado esperado

En la pestaña de mensajes/notices verás:
- `PASO 0 OK: dependencias, columnas, comisiones (0/false) y cero colisiones verificados.`
- `SMOKE TEST OK: operations_history, producer_statement (si había productor), list_incidents y dashboard ejecutados con stock_restoration_overflow vacía.`
- `PASO 10 OK: integridad completa verificada. Listo para COMMIT.`

En la tabla de resultados final (`SELECT` posterior al `COMMIT`) debes ver exactamente:

| Columna | Valor esperado |
|---|---:|
| `public_admin_rpcs_expected_29` | `29` |
| `private_admin_rpcs_expected_29` | `29` |
| `private_tables_with_rls_expected_5` | `5` |
| `overflow_rows` | `0` |
| `rate_bps_expected_0` | `0` |
| `commercial_reviewed_expected_false` | `false` |

> Si la tabla `public.uzta_producers` o `uzta_private.commission_admins` estuviera vacía, el Paso 10 emitirá un `NOTICE` explícito (`SMOKE TEST PARCIAL`) indicando qué prueba concreta se omitió; en un proyecto con al menos un admin y un productor, ambas pruebas se ejecutan realmente.

---

## Cómo comprobar el éxito después

1. Abre la aplicación UZTA con una cuenta incluida en `uzta_private.commission_admins` y entra en `/admin`.
2. Comprueba que **Inicio** deja de mostrar el aviso de migración no aplicada y que cargan **Productores**, **Productos**, **Pedidos**, **Recogidas**, **Clientes**, **Finanzas**, **Reseñas e incidencias**, **Informes**, **Configuración** y **Auditoría**.
3. En **Finanzas**, confirma que las comisiones siguen inactivas (`0` / no revisadas).
4. En **Informes**, previsualiza **Extracto mensual por productor** e **Historial de operaciones**.
5. Si prefieres una verificación SQL adicional de solo lectura (por ejemplo, comprobar que un usuario no admin recibe `42501`), hazlo iniciando sesión en la app con una cuenta normal y confirmando que no puede leer ni ejecutar ninguna sección de `/admin`.

*(Nota: la RPC `uzta_admin_application_events` usada por el módulo separado de solicitudes de productor **no** pertenece a estas 8 migraciones.)*

---

## Registro del historial de migraciones (`supabase_migrations.schema_migrations`)

Este instalador **no inserta filas manualmente** en `supabase_migrations.schema_migrations` porque el esquema/uso interno de esa tabla pertenece a Supabase CLI (columnas `version`, `name`, `statements text[]`). La forma oficial y segura de sincronizar el historial tras ejecutar el instalador en SQL Editor es usar **`supabase migration repair`** desde un entorno autenticado con Supabase CLI:

```bash
supabase migration repair --status applied \
  20261227150000 \
  20261227160000 \
  20261228100000 \
  20261228110000 \
  20261228120000 \
  20261228130000 \
  20261228140000 \
  20261228150000
```

**MUY IMPORTANTE:**
- **NO** marques `20261226110000` (`seller_applications_m1.sql`) como aplicada: de ese archivo solo se ha incorporado la tabla aislada `uzta_private.stock_restoration_overflow` (que usa `CREATE TABLE IF NOT EXISTS`, por lo que seguirá siendo compatible cuando en el futuro se aplique `20261226110000_seller_applications_m1.sql` completa).
- Si usas Supabase CLI en un proyecto enlazado (`supabase link --project-ref abgysktjctrxfkcejjwu`), añade `--remote` si tu versión del CLI lo requiere.
- Comprueba después con `supabase migration list` que las 8 versiones administrativas aparecen registradas como aplicadas antes de ejecutar un futuro `supabase db push`.

---

## Cómo actuar si falla

1. **Si falla durante la ejecución del instalador:**
   - Gracias a `BEGIN ... COMMIT`, **no ha quedado nada parcialmente instalado**.
   - Copia el mensaje exacto del error (indicará el objeto faltante, la colisión o la verificación de integridad que falló) y corrige la causa antes de reintentar.
   - Si el mensaje indica `function_exists` o `table_exists`, significa que parte de las migraciones ya estaba presente: **no** ejecutes el instalador ni borres nada; inspecciona primero qué objetos existen.
2. **Si ya se hizo `COMMIT` y necesitas revertir:**
   - Ejecuta los rollbacks de `supabase/rollback/` en **orden inverso exacto** (`admin_reports_v1.sql` → `admin_reviews_incidents_v1.sql` → `admin_customers_finance_v1.sql` → `admin_catalog_orders_v1.sql` → `admin_producers_v2.sql` → `admin_dashboard.sql` → `admin_producers.sql` → `admin_panel_core.sql`).
   - Ten en cuenta que `admin_panel_core.sql` y `admin_reports_v1.sql` eliminan de forma irreversible los registros guardados en `admin_audit_log`, `admin_expenses`, `admin_report_counters` y `admin_report_documents`.
   - En `supabase/rollback/admin_reports_v1.sql`, las sentencias `drop trigger if exists ... on uzta_private.admin_report_documents` / `admin_expenses` requieren que esas tablas todavía existan (si ya se habían borrado, omite esas líneas de trigger).
   - La tabla vacía `uzta_private.stock_restoration_overflow` puede mantenerse sin efectos secundarios (no modifica ningún flujo actual) o eliminarse manualmente solo si confirmas que tiene `0` filas y ninguna migración posterior la usa.
