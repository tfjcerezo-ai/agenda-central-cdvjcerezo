-- Plantillas de la campaña de correo por tipo de cliente (05/12/2026, decidido por Javi):
-- 1.er correo: una por tipo (Instalador, Pescado, Carne, Congelado, General). 2.º (con catálogo) y 3.º (último): generales.
-- Basadas en los correos enviados desde javier@induvec.com (instaladores, Aiadhesa/congelado, Cabomar y Grupo Frisa/pescado).
alter table crm_plantillas add column if not exists segmento text not null default 'General';
alter table crm_plantillas drop constraint if exists crm_plantillas_proyecto_id_n_key;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'crm_plantillas_proy_seg_n_key') then
    alter table crm_plantillas add constraint crm_plantillas_proy_seg_n_key unique (proyecto_id, segmento, n);
  end if;
end $$;

insert into crm_plantillas (proyecto_id, segmento, n, asunto, cuerpo) values
('todos', 'Instalador', 1, 'Material para rematar y proteger cámaras frigoríficas · INDUVEC', $t$Buenos días, {nombre}:

Soy Javier Cerezo, director comercial de INDUVEC. Suministramos a instaladores de frío el material para rematar y proteger las cámaras y salas que montan:

- Protecciones: bolardos, barreras y zócalo de protección frente a golpes de transpaletas y carretillas.
- Perfiles sanitarios: kit de remate cóncavo, escocias y perfiles base para panel sándwich.
- Revestimientos: paneles de PVC para pared y techo, y lama de PVC para cortinas frigoríficas.

Es fabricación nacional, con precios de tarifa publicados en www.induvec.com, y le pasamos precio en 24/48 h.

¿Le envío el catálogo con las fichas técnicas?

Un saludo,

Javier Cerezo Martínez
Fundador y director comercial · España y Portugal
INDUVEC | Suministro industrial
+34 670 86 56 67 · www.induvec.com$t$),
('todos', 'Pescado', 1, 'Protecciones e higiene para salas de procesado de pescado · INDUVEC', $t$Buenos días, {nombre}:

Soy Javier Cerezo, director comercial de INDUVEC. En plantas de procesado de pescado y conserveras como {empresa} suministramos el material para proteger y mantener las cámaras, los muelles y las salas de elaboración:

- Protecciones: bolardos, barreras y zócalo de protección frente a golpes de transpaletas y carretillas en cámaras, muelles y pasillos.
- Lama de PVC para cortinas frigoríficas en puertas de cámara y muelles.
- Higiene en salas: paneles de PVC para pared y techo y perfil sanitario cóncavo en el encuentro pared-suelo, para que no queden esquinas donde se acumule suciedad.

Es fabricación nacional, con precios de tarifa publicados en www.induvec.com, y le pasamos precio en 24/48 h.

¿Me indica quién lleva el mantenimiento de las instalaciones, o prefiere que le envíe directamente el catálogo?

Un saludo,

Javier Cerezo Martínez
Fundador y director comercial · España y Portugal
INDUVEC | Suministro industrial
+34 670 86 56 67 · www.induvec.com$t$),
('todos', 'Carne', 1, 'Protecciones e higiene para salas de despiece y cámaras · INDUVEC', $t$Buenos días, {nombre}:

Soy Javier Cerezo, director comercial de INDUVEC. En mataderos, salas de despiece e industrias cárnicas como {empresa} suministramos el material para proteger y mantener las cámaras, los muelles y las salas de elaboración:

- Protecciones: bolardos, barreras y zócalo de protección frente a golpes de transpaletas y carretillas en cámaras, muelles y pasillos.
- Lama de PVC para cortinas frigoríficas en puertas de cámara y muelles.
- Higiene en salas: paneles de PVC para pared y techo y perfil sanitario cóncavo en el encuentro pared-suelo, para que no queden esquinas donde se acumule suciedad.

Es fabricación nacional, con precios de tarifa publicados en www.induvec.com, y le pasamos precio en 24/48 h.

¿Me indica quién lleva el mantenimiento de las instalaciones, o prefiere que le envíe directamente el catálogo?

Un saludo,

Javier Cerezo Martínez
Fundador y director comercial · España y Portugal
INDUVEC | Suministro industrial
+34 670 86 56 67 · www.induvec.com$t$),
('todos', 'Congelado', 1, 'Protecciones y revestimientos para cámaras de congelado · INDUVEC', $t$Buenos días, {nombre}:

Soy Javier Cerezo, director comercial de INDUVEC. En plantas de congelado como {empresa} suministramos el material para proteger y mantener las cámaras de congelado, los muelles y las salas de elaboración:

- Protecciones: bolardos, barreras y zócalo de protección frente a golpes de transpaletas y carretillas en cámaras, muelles y pasillos.
- Lama de PVC para cortinas frigoríficas en puertas de cámara y muelles.
- Higiene en salas: paneles de PVC para pared y techo y perfil sanitario cóncavo en el encuentro pared-suelo, para que no queden esquinas donde se acumule suciedad.

Es fabricación nacional, con precios de tarifa publicados en www.induvec.com, y le pasamos precio en 24/48 h.

¿Me indica quién lleva el mantenimiento de las plantas, o prefiere que le envíe directamente el catálogo?

Un saludo,

Javier Cerezo Martínez
Fundador y director comercial · España y Portugal
INDUVEC | Suministro industrial
+34 670 86 56 67 · www.induvec.com$t$),
('todos', 'General', 1, 'Protecciones y revestimientos higiénicos para salas y cámaras · INDUVEC', $t$Buenos días, {nombre}:

Soy Javier Cerezo, director comercial de INDUVEC. En la industria alimentaria suministramos el material para proteger y mantener las cámaras, los muelles y las salas de elaboración:

- Protecciones: bolardos, barreras y zócalo de protección frente a golpes de transpaletas y carretillas.
- Lama de PVC para cortinas frigoríficas en puertas de cámara y muelles.
- Higiene en salas: paneles de PVC para pared y techo y perfil sanitario cóncavo en el encuentro pared-suelo.

Es fabricación nacional, con precios de tarifa publicados en www.induvec.com, y le pasamos precio en 24/48 h.

¿Le envío el catálogo con las fichas técnicas?

Un saludo,

Javier Cerezo Martínez
Fundador y director comercial · España y Portugal
INDUVEC | Suministro industrial
+34 670 86 56 67 · www.induvec.com$t$),
('todos', 'General', 2, 'Catálogo técnico INDUVEC · protecciones y revestimientos higiénicos', $t$Buenos días, {nombre}:

Le escribí hace unos días para presentarle INDUVEC. Le dejo nuestro catálogo técnico 2026, con fichas técnicas y precios de tarifa, para que pueda verlo con calma. Lo puede descargar desde la portada de www.induvec.com.

Lo que más nos piden empresas como {empresa}:

- Protecciones frente a golpes de transpaletas y carretillas: bolardos, barreras y zócalos.
- Cortinas de lama de PVC para cámaras y muelles.
- Perfiles sanitarios y paneles de PVC para salas higiénicas.

Si me indica qué necesita, o me manda unas fotos o medidas, le paso precio en 24/48 h.

Un saludo,

Javier Cerezo Martínez
Fundador y director comercial · España y Portugal
INDUVEC | Suministro industrial
+34 670 86 56 67 · www.induvec.com$t$),
('todos', 'General', 3, 'Último correo · INDUVEC', $t$Buenos días, {nombre}:

No quiero insistir más de la cuenta, así que este es mi último correo.

Si en algún momento {empresa} necesita protecciones frente a golpes, cortinas de lama de PVC o revestimientos higiénicos para cámaras y salas, aquí me tiene: le paso precio en 24/48 h.

Y si no es usted la persona adecuada, ¿me indica a quién debería dirigirme?

Gracias y un saludo,

Javier Cerezo Martínez
Fundador y director comercial · España y Portugal
INDUVEC | Suministro industrial
+34 670 86 56 67 · www.induvec.com$t$)
on conflict (proyecto_id, segmento, n) do update set asunto = excluded.asunto, cuerpo = excluded.cuerpo, actualizado = now();
