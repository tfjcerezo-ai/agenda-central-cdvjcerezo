-- 1.er correo para Constructora / ingeniería (prescriptores), 05/12/2026.
insert into crm_plantillas (proyecto_id, segmento, n, asunto, cuerpo) values
('todos', 'Constructora', 1, 'Protecciones y acabados higiénicos para sus obras de industria alimentaria · INDUVEC', $t$Buenos días, {nombre}:

Soy Javier Cerezo, director comercial de INDUVEC. Trabajamos con constructoras e ingenierías que proyectan y ejecutan obras de industria alimentaria, cámaras frigoríficas y salas limpias, y les suministramos el material de protección y acabado higiénico:

- Protecciones: bolardos, barreras y zócalo de protección frente a golpes de transpaletas y carretillas.
- Perfiles sanitarios: kit de remate cóncavo, escocias y perfiles base para panel sándwich.
- Revestimientos: paneles de PVC para pared y techo, y lama de PVC para cortinas frigoríficas.

Es fabricación nacional, con fichas técnicas para memoria y pliegos, precios de tarifa publicados en www.induvec.com y presupuesto por mediciones en 24/48 h.

Si tienen alguna obra en estudio o en ejecución, ¿me indica a quién le puedo enviar el catálogo técnico para que lo tengan en cuenta en sus proyectos?

Un saludo,

Javier Cerezo Martínez
Fundador y director comercial · España y Portugal
INDUVEC | Suministro industrial
+34 670 86 56 67 · www.induvec.com$t$)
on conflict (proyecto_id, segmento, n) do update set asunto = excluded.asunto, cuerpo = excluded.cuerpo, actualizado = now();
