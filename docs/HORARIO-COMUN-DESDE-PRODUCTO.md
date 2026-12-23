# Horario común desde el producto

Cristian eligió un horario común para todos los productos, con edición directa
desde el formulario de publicación. No hay horarios específicos por producto.

`WeeklyHoursFields` comparte los controles entre «Horarios y entregas» y el
formulario del producto. Se pueden activar días, copiar un horario a los días
abiertos y modificar las horas de un día concreto. Guardar sin cambios conserva
las diferencias entre días; el antiguo editor homogeneizaba todas las horas.

El formulario del producto muestra «Cuándo se puede recoger», el horario actual
y el aviso de que es común para toda la tienda. Los cambios son un borrador hasta
guardar el producto; cerrar el formulario los descarta. La fecha y la franja del
comprador siguen usando los slots del productor y las reservas anteriores
conservan su copia del horario.

El comando `product` admite `openingHours` opcional. Sin ese campo, se conserva
el guardado anterior. Con él, se valida el horario y se llama a
`uzta_save_product_with_hours` para guardar producto y horario en una transacción.
Las políticas existentes de propietario y aprobación siguen aplicándose: la
función es SECURITY INVOKER, fija search_path y no permite campos no admitidos.
El generador de franjas existente se ejecuta al cambiar el horario de la tienda.

La migración `20261113092000_product_with_opening_hours.sql` fue aplicada al
proyecto UZTA `abgysktjctrxfkcejjwu` mediante la conexión «uzta». Se verificaron
los permisos de ejecución y la validación del horario en ese proyecto. La
configuración `productScheduleReady` se activó después. El formulario utiliza
el mismo horario de la tienda y conserva una única recogida para todos los
productos de cada pedido a ese productor.

Las pruebas de PostgreSQL en memoria verifican el guardado conjunto, la
generación de franjas, el rechazo de otras cuentas y visitantes, la lista de
campos admitidos y la reversión completa si el producto es inválido. No se crearon
productos ni reservas de prueba en el proyecto alojado.
