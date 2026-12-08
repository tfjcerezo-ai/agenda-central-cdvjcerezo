/* Datos de ejemplo de la DEMO del CRM de CDV by JCerezo.
   Todo es inventado: empresas, personas, teléfonos (600 0xx xxx) y correos (dominio .ejemplo).
   Las fechas se calculan respecto al día en que se abre la demo, para que siempre parezca actual. */
window.CDV_DEMO_DATOS = function () {
  const hoy = new Date(); hoy.setHours(12, 0, 0, 0);
  const d = (n) => { const x = new Date(hoy); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  const ts = (n, h = "10:00") => { const x = new Date(hoy); x.setDate(x.getDate() + n); const [hh, mm] = h.split(":"); x.setHours(+hh, +mm, 0, 0); return x.toISOString(); };
  const lunes = (() => { const x = new Date(hoy); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.toISOString().slice(0, 10); })();
  const mes1 = d(0).slice(0, 8) + "01";

  const U = {dir: "00000000-0000-4000-8000-000000000001", carlos: "00000000-0000-4000-8000-000000000002", marta: "00000000-0000-4000-8000-000000000003", pablo: "00000000-0000-4000-8000-000000000004"};
  const NOM = {[U.dir]: "Laura Martín", [U.carlos]: "Carlos Ruiz", [U.marta]: "Marta Gómez", [U.pablo]: "Pablo Díaz"};

  const crm_perfiles = [
    {id: U.dir, nombre: "Laura Martín", email: "laura.martin@empresademo.ejemplo", rol: "director", activo: true, creado: ts(-120)},
    {id: U.carlos, nombre: "Carlos Ruiz", email: "carlos.ruiz@empresademo.ejemplo", rol: "closer", activo: true, creado: ts(-110)},
    {id: U.marta, nombre: "Marta Gómez", email: "marta.gomez@empresademo.ejemplo", rol: "closer", activo: true, creado: ts(-100)},
    {id: U.pablo, nombre: "Pablo Díaz", email: "pablo.diaz@empresademo.ejemplo", rol: "setter", activo: true, creado: ts(-90)},
  ];
  const crm_proyectos = [
    {id: "climatizacion", nombre: "Climatización", cuenta: "Empresa Demo", ticket: 4500, com_cdv: 10, com_closer: 5, com_setter: 2, estado: "Activo", ficha_compra: true},
    {id: "mantenimiento", nombre: "Contratos de mantenimiento", cuenta: "Empresa Demo", ticket: 1200, com_cdv: 10, com_closer: 8, com_setter: 0, estado: "Activo", ficha_compra: true},
    {id: "formacion", nombre: "Formación técnica", cuenta: "Empresa Demo", ticket: 900, com_cdv: 10, com_closer: 5, com_setter: 2, estado: "Activo", ficha_compra: true},
  ];
  const crm_miembros = [
    {perfil_id: U.carlos, proyecto_id: "climatizacion", socio: false}, {perfil_id: U.carlos, proyecto_id: "formacion", socio: false},
    {perfil_id: U.marta, proyecto_id: "climatizacion", socio: false}, {perfil_id: U.marta, proyecto_id: "mantenimiento", socio: false},
    {perfil_id: U.pablo, proyecto_id: "climatizacion", socio: false}, {perfil_id: U.pablo, proyecto_id: "mantenimiento", socio: false},
  ];
  const crm_productos = [
    {id: "clima-equipos", proyecto_id: "climatizacion", nombre: "Equipos e instalación", com_cdv: 10, com_closer: 5, com_setter: 2, orden: 1},
    {id: "mant-anual", proyecto_id: "mantenimiento", nombre: "Mantenimiento anual", com_cdv: 10, com_closer: 8, com_setter: 0, orden: 2},
    {id: "form-curso", proyecto_id: "formacion", nombre: "Curso técnico", com_cdv: 10, com_closer: 5, com_setter: 2, orden: 3},
  ];
  const cat = [
    ["CL-001", "Split 1x1 3,5 kW con bomba de calor", "Equipos", "ud", 890, 610],
    ["CL-002", "Split 1x1 5 kW con bomba de calor", "Equipos", "ud", 1150, 790],
    ["CL-003", "Equipo de conductos 7 kW", "Equipos", "ud", 2650, 1850],
    ["CL-004", "Aerotermia 8 kW para calefacción y agua caliente", "Equipos", "ud", 5200, 3700],
    ["CL-010", "Instalación estándar (hasta 3 m de línea)", "Instalación", "ud", 350, 180],
    ["CL-011", "Metro adicional de línea frigorífica", "Instalación", "m", 28, 12],
    ["MT-001", "Mantenimiento preventivo anual por equipo", "Mantenimiento", "año", 120, 55],
    ["FO-001", "Curso de instalador de climatización (20 h)", "Formación", "plaza", 450, 150],
  ];
  const crm_catalogo = cat.map(([ref, nombre, categoria, unidad, precio], i) => ({id: "demo-" + ref, proyecto_id: ref.startsWith("MT") ? "mantenimiento" : ref.startsWith("FO") ? "formacion" : "climatizacion", ref, codigo: ref, nombre, categoria, unidad, precio, activo: true, orden: i + 1, precio_libre: false, detalle: null, ref_web: null, pieza_m: null}));
  const crm_catalogo_neta = cat.map(([ref, , , , precio, neta]) => ({id: "demo-" + ref, proyecto_id: null, neta, margen: Math.round((precio - neta) / precio * 100)}));

  // [empresa, contacto, cargo, ciudad, tipo, proyecto, etapa, valor, prioridad, origen, closer, setter, días desde alta, respuesta, próximo paso, días al próximo paso]
  const L = [
    ["Hotel Mirador del Puerto", "Andrés Soler", "Director", "Valencia", "Hostelería", "climatizacion", "Negociación", 18600, "alta", "Llamada en frío", "carlos", "pablo", 34, "respondio", "Llamar para cerrar descuento por volumen", 1],
    ["Restaurante La Brasa de Elena", "Elena Rubio", "Propietaria", "Madrid", "Hostelería", "climatizacion", "Propuesta", 4200, "media", "Instagram", "marta", "pablo", 21, "respondio", "Seguimiento de la propuesta", -2],
    ["Clínica Dental Sonrisa Norte", "Javier Prieto", "Gerente", "Bilbao", "Salud", "climatizacion", "Cierre ganado", 6950, "alta", "Referido", "carlos", "pablo", 48, "respondio", "Programar la instalación", 6],
    ["Panadería Hermanos Llorente", "Rosa Llorente", "Socia", "Zaragoza", "Comercio", "climatizacion", "Contactado", 0, "media", "Base de datos", "marta", "pablo", 6, "no", "Enviar 2.º correo con catálogo", 0],
    ["Oficinas Torre Levante", "Sergio Navas", "Jefe de mantenimiento", "Alicante", "Oficinas", "climatizacion", "Reunión", 22000, "alta", "LinkedIn", "carlos", null, 19, "respondio", "Visita técnica al edificio", 2],
    ["Gimnasio Fuerza Urbana", "Iván Cortés", "Gerente", "Sevilla", "Ocio y deporte", "climatizacion", "Info enviada", 0, "media", "Facebook", "marta", "pablo", 11, "no", "Enviar 3.er correo", -1],
    ["Farmacia Plaza Mayor 12", "Nuria Ortega", "Titular", "Valladolid", "Comercio", "climatizacion", "Seguimiento", 0, "baja", "Base de datos", "carlos", "pablo", 16, "no", "Llamada en frío", 1],
    ["Colegio Montesol", "Amparo Ferrer", "Directora", "Castellón", "Educación", "climatizacion", "Propuesta", 31500, "alta", "Evento", "carlos", null, 28, "respondio", "Presentar la propuesta al consejo escolar", 4],
    ["Supermercados Frescor", "Daniel Vidal", "Responsable de compras", "Murcia", "Comercio", "climatizacion", "Nuevo", 0, "media", "Cualificador CEREZUS", "marta", "pablo", 1, null, "1.er correo de presentación", 0],
    ["Academia de Idiomas Puente", "Lucía Herrera", "Directora", "Málaga", "Educación", "climatizacion", "No contesta", 0, "baja", "Base de datos", "marta", "pablo", 25, "no", "Última llamada antes de descartar", 0],
    ["Talleres Mecánicos Ruiz e Hijos", "Tomás Ruiz", "Propietario", "Córdoba", "Industria", "climatizacion", "Descartado", 0, "baja", "Llamada en frío", "carlos", "pablo", 30, "no", null, null],
    ["Bodegas Viña Clara", "Pilar Esteve", "Gerente", "Logroño", "Industria", "climatizacion", "Cierre perdido", 12400, "media", "Web", "carlos", null, 40, "respondio", null, null],
    ["Comunidad de Propietarios Avda. del Sol 45", "Manuel Castro", "Presidente", "Valencia", "Comunidad de vecinos", "climatizacion", "Info enviada", 0, "media", "Referido", "marta", "pablo", 9, "respondio", "Llamar para concretar visita", 1],
    ["Hostal Las Dunas", "Carmen Sáez", "Propietaria", "Almería", "Hostelería", "climatizacion", "Contactado", 0, "media", "Campaña de mailing", "carlos", "pablo", 4, "no", "Enviar 2.º correo con catálogo", 2],
    ["Óptica Visión Clara", "Raúl Peña", "Gerente", "Granada", "Comercio", "climatizacion", "Nuevo", 0, "baja", "Web", "marta", null, 0, "web", "Llamar hoy: ha descargado el catálogo", 0],
    ["Residencia Los Almendros", "Teresa Molina", "Directora", "Toledo", "Salud", "mantenimiento", "Cierre ganado", 2160, "alta", "Cliente existente", "marta", null, 60, "respondio", "Primera revisión trimestral", 12],
    ["Galería Comercial El Faro", "Óscar Lozano", "Administrador", "Cádiz", "Comercio", "mantenimiento", "Negociación", 2400, "alta", "Llamada en frío", "marta", "pablo", 22, "respondio", "Enviar contrato revisado", 0],
    ["Cafetería Central 7", "Beatriz Rey", "Encargada", "Salamanca", "Hostelería", "mantenimiento", "Contactado", 0, "baja", "Base de datos", "marta", "pablo", 5, "no", "Enviar 2.º correo", 3],
    ["Hotel Brisa Marina", "Hugo Medina", "Jefe de mantenimiento", "Benidorm", "Hostelería", "mantenimiento", "Reunión", 3600, "alta", "LinkedIn", "marta", "pablo", 14, "respondio", "Videollamada con dirección", 3],
    ["Coworking La Fábrica", "Irene Campos", "Socia fundadora", "Madrid", "Oficinas", "mantenimiento", "Cierre ganado", 1140, "media", "Instagram", "marta", "pablo", 52, "respondio", "Encuesta de satisfacción", 20],
    ["Asador del Río", "Ramón Gil", "Propietario", "Burgos", "Hostelería", "mantenimiento", "No contesta", 0, "baja", "Campaña de mailing", "marta", "pablo", 27, "no", "Llamada en frío (2/3)", -1],
    ["Instaladora Térmica Valle", "Alberto Sanz", "Gerente", "Pamplona", "Industria", "formacion", "Propuesta", 2700, "media", "LinkedIn", "carlos", "pablo", 18, "respondio", "Confirmar número de alumnos", 1],
    ["Grupo Reformas Atlas", "Silvia Marín", "Responsable de RR. HH.", "Madrid", "Industria", "formacion", "Cierre ganado", 1800, "media", "Referido", "carlos", null, 35, "respondio", "Enviar calendario del curso", 5],
    ["Electricidad Benítez", "Fernando Benítez", "Autónomo", "Huelva", "Industria", "formacion", "Info enviada", 0, "baja", "Facebook", "carlos", "pablo", 8, "web", "Llamar para resolver dudas del temario", 0],
    ["Frigoríficos del Sur", "Ana Robles", "Directora técnica", "Jaén", "Industria", "formacion", "Seguimiento", 0, "media", "Base de datos", "carlos", "pablo", 13, "no", "Enviar 3.er correo", -3],
    ["Bar Las Tapas de Toño", "Antonio Moya", "Propietario", "Albacete", "Hostelería", "climatizacion", "Nuevo", 0, "media", "Web", "carlos", null, 0, "web", "Llamar: pidió presupuesto en la web", 0],
  ];
  const ORDEN = ["Nuevo", "No contesta", "Contactado", "Info enviada", "Seguimiento", "Reunión", "Propuesta", "Negociación"];
  const slug = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "").slice(0, 18);
  const crm_leads = [], crm_actividad = [], crm_presupuestos = [], crm_compras = [], ventas = [], crm_reuniones = [];
  let aid = 1, pzN = 101;
  const act = (lead, dia, tipo, texto, autor, h = "10:30") => crm_actividad.push({id: aid++, lead_id: lead, autor_id: autor, tipo, texto, fecha: ts(dia, h)});
  const lineas = (ref, cant) => { const c = cat.find(x => x[0] === ref); return {id: "demo-" + ref, dto: 0, ref, neta: c[5], fuera: false, libre: false, codigo: ref, nombre: c[1], precio: c[4], unidad: c[3], cantidad: cant}; };
  const LIN = {
    "Hotel Mirador del Puerto": [["CL-003", 6], ["CL-010", 6], ["CL-011", 40]], "Restaurante La Brasa de Elena": [["CL-002", 3], ["CL-010", 3]],
    "Clínica Dental Sonrisa Norte": [["CL-001", 5], ["CL-010", 5], ["CL-011", 20]], "Colegio Montesol": [["CL-004", 5], ["CL-003", 2], ["CL-010", 7]],
    "Bodegas Viña Clara": [["CL-003", 4], ["CL-010", 4]], "Galería Comercial El Faro": [["MT-001", 20]], "Residencia Los Almendros": [["MT-001", 18]],
    "Hotel Brisa Marina": [["MT-001", 30]], "Coworking La Fábrica": [["MT-001", 9]], "Instaladora Térmica Valle": [["FO-001", 6]], "Grupo Reformas Atlas": [["FO-001", 4]],
  };
  L.forEach((x, i) => {
    const [empresa, contacto, cargo, ciudad, tipo, proy, etapa, valor, prio, origen, closer, setter, alta, resp, paso, pasoDia] = x;
    const id = 1001 + i, dom = slug(empresa) + ".ejemplo";
    const cl = U[closer], st = setter ? U[setter] : null, quien = st || cl;
    const ultimo = Math.min(-0, -Math.max(0, Math.floor(alta / 6)));
    crm_leads.push({id, empresa, contacto, cargo, telefono: "", movil: "600 0" + String(10 + i).padStart(2, "0") + " " + String(100 + i * 7).slice(-3), email: contacto.split(" ")[0].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "") + "@" + dom,
      proyecto_id: proy, etapa, valor, prioridad: prio, origen, closer_id: cl, setter_id: st, proximo_paso: paso, proximo_paso_fecha: pasoDia == null ? null : d(pasoDia),
      motivo_perdida: etapa === "Descartado" ? "No le interesa" : etapa === "Cierre perdido" ? "Precio" : null, creado_por: quien, creado: ts(-alta, "09:15"), actualizado: ts(ultimo, "17:40"),
      productos: [], interes: null, tipo_cliente: tipo, ciudad, direccion: null, cif: null, web: "www." + dom, extra: resp ? {respuesta: resp} : {}, entregas: [], entrega_fiscal: false});
    // Historial según hasta dónde ha llegado
    const nivel = etapa === "Cierre ganado" || etapa === "Cierre perdido" ? 8 : etapa === "Descartado" ? 4 : ORDEN.indexOf(etapa);
    let dia = -alta;
    act(id, dia, "nota", origen === "Web" ? "Lead recibido desde la web" : "Lead creado · origen: " + origen, quien, "09:15");
    if (nivel >= 2 || etapa === "No contesta") { dia += 1; act(id, dia, "correo", "1.er correo", quien); act(id, dia, "etapa", "Nuevo → Contactado", quien); }
    if (etapa === "No contesta") { act(id, dia + 4, "correo", "2.º correo", quien); act(id, dia + 9, "correo", "3.er correo", quien); act(id, dia + 12, "llamada", "No contesta", quien, "12:10"); act(id, dia + 14, "etapa", "Seguimiento → No contesta", quien); }
    if (nivel >= 3) { dia += 3; act(id, dia, "correo", "2.º correo", quien); act(id, dia, "nota", "Catálogo enviado en PDF", quien); act(id, dia, "etapa", "Contactado → Info enviada", quien); }
    if (nivel >= 4) { dia += 3; act(id, dia, "correo", "3.er correo", quien); act(id, dia, "etapa", "Info enviada → Seguimiento", quien); }
    if (nivel >= 5) { dia += 2; act(id, dia, "llamada", "Interesado", cl, "11:20"); act(id, dia, "etapa", "Seguimiento → Reunión", cl); act(id, dia, "nota", "Le encaja: quiere ver opciones y plazos. Decide " + contacto.split(" ")[0] + ".", cl, "11:25"); }
    if (nivel >= 6 && LIN[empresa]) {
      dia += 3;
      const ls = LIN[empresa].map(([r, c]) => lineas(r, c)), sub = Math.round(ls.reduce((s, l) => s + l.precio * l.cantidad, 0) * 100) / 100;
      const est = etapa === "Cierre ganado" ? "aceptado" : etapa === "Cierre perdido" ? "rechazado" : "enviado";
      crm_presupuestos.push({id: pzN, lead_id: id, proyecto_id: proy, numero: "P26-0" + pzN, fecha: d(dia), validez: d(dia + 30), estado: est, lineas: ls, subtotal: sub, iva: Math.round(sub * 21) / 100, total: Math.round(sub * 121) / 100, notas: "Instalación en un plazo de 2 a 3 semanas desde la aceptación.", creado_por: cl, creado: ts(dia, "16:00"), actualizado: ts(dia, "16:00"), enviado_fab: null, pedido_web_id: null, entrega: null});
      act(id, dia, "nota", "Propuesta P26-0" + pzN + " enviada", cl, "16:05"); act(id, dia, "etapa", "Reunión → Propuesta", cl, "16:05"); pzN++;
    }
    if (nivel >= 7) { dia += 4; act(id, dia, "llamada", "Contesta", cl, "13:00"); act(id, dia, "nota", "Pide un 5 % por volumen y pagar en dos plazos.", cl, "13:05"); act(id, dia, "etapa", "Propuesta → Negociación", cl, "13:05"); }
    if (etapa === "Cierre ganado") { dia += 3; act(id, dia, "etapa", "Negociación → Cierre ganado", cl, "18:00"); act(id, dia, "nota", "Firmado. Cliente muy satisfecho con el trato.", cl, "18:02"); }
    if (etapa === "Cierre perdido") { dia += 5; act(id, dia, "etapa", "Negociación → Cierre perdido (Precio)", cl, "17:00"); act(id, dia, "nota", "Se va con otra empresa un 12 % más barata.", cl, "17:01"); }
    if (etapa === "Descartado") { act(id, dia + 6, "llamada", "No interesado", quien, "12:40"); act(id, dia + 6, "etapa", "Seguimiento → Descartado (No le interesa)", quien, "12:41"); }
  });

  // Ventas cerradas (con su compra en la ficha)
  const cierre = (empresa, importe, tipo, diasAtras, estadoV, cuota) => {
    const l = crm_leads.find(x => x.empresa === empresa), p = crm_proyectos.find(x => x.id === l.proyecto_id);
    const cid = 501 + crm_compras.length;
    crm_compras.push({id: cid, lead_id: l.id, fecha: d(-diasAtras), producto: p.nombre, descripcion: tipo === "mensual" ? "Contrato de mantenimiento mensual" : "Según propuesta aceptada", cantidad: 1, unidad: tipo === "mensual" ? "mes" : "ud", importe: tipo === "mensual" ? cuota : importe, estado: estadoV === "comision_cobrada" ? "cobrado" : "servido", notas: null, creado_por: l.closer_id, creado: ts(-diasAtras, "18:10"), presupuesto_id: null});
    const base = tipo === "mensual" ? cuota : importe;
    ventas.push({id: 901 + ventas.length, cliente: empresa, importe: base, closer: NOM[l.closer_id], setter: l.setter_id ? NOM[l.setter_id] : null, fecha_cobro: d(-diasAtras + 3), estado: estadoV,
      com_cdv: Math.round(base * p.com_cdv) / 100, com_closer: Math.round(base * p.com_closer) / 100, com_setter: l.setter_id ? Math.round(base * p.com_setter) / 100 : 0, com_jr: 0,
      proyecto: p.nombre, tipo_cobro: tipo, closer2: null, com_closer2: null, liquidado_cdv: estadoV === "comision_cobrada", notas: tipo === "mensual" ? "Cuota mensual desde " + d(-diasAtras + 3) : null,
      producto: (crm_productos.find(x => x.proyecto_id === p.id) || {}).nombre || null, inicio_cuotas: tipo === "mensual" ? d(-diasAtras + 3) : null, fin_cuotas: null, crm_compra_id: cid});
  };
  cierre("Clínica Dental Sonrisa Norte", 6950, "unico", 12, "cobrado");
  cierre("Grupo Reformas Atlas", 1800, "unico", 20, "comision_cobrada");
  cierre("Residencia Los Almendros", 2160, "mensual", 70, "pendiente", 180);
  cierre("Coworking La Fábrica", 1140, "mensual", 40, "pendiente", 95);

  // Reuniones (pasadas y próximas)
  const reu = (empresa, dia, h, tipo, titulo, estado = "programada") => { const l = crm_leads.find(x => x.empresa === empresa); const ini = ts(dia, h), fin = new Date(new Date(ini).getTime() + 3600e3).toISOString(); crm_reuniones.push({id: 301 + crm_reuniones.length, titulo, lead_id: l.id, proyecto_id: l.proyecto_id, responsable_id: l.closer_id, inicio: ini, fin, tipo, lugar: tipo === "videollamada" ? "Videollamada" : l.ciudad, notas: null, estado, creado_por: l.closer_id, creado: ts(dia - 3)}); };
  reu("Oficinas Torre Levante", 2, "10:00", "visita", "Visita técnica al edificio");
  reu("Hotel Brisa Marina", 3, "16:30", "videollamada", "Presentación del plan de mantenimiento");
  reu("Colegio Montesol", 4, "12:00", "reunion", "Presentación al consejo escolar");
  reu("Hotel Mirador del Puerto", 1, "09:30", "llamada", "Cierre del descuento por volumen");
  reu("Clínica Dental Sonrisa Norte", -15, "11:00", "visita", "Visita y medición", "hecha");

  const crm_objetivos = [];
  const obj = (periodo, inicio, vals) => Object.entries(vals).forEach(([indicador, valor]) => crm_objetivos.push({id: crm_objetivos.length + 1, periodo, inicio, proyecto: "todos", comercial: "todos", indicador, valor, actualizado: ts(-1), actualizado_por: U.dir}));
  obj("semana", lunes, {tocadosN: 25, nuevos: 8, c1: 10, c2: 6, c3: 4, llN: 12, reuniones: 3, pzN: 2, pzImp: 15000, ganN: 1, ganImp: 5000});
  obj("mes", mes1, {tocadosN: 90, nuevos: 30, c1: 40, c2: 25, c3: 15, llN: 45, reuniones: 10, pzN: 8, pzImp: 60000, ganN: 4, ganImp: 20000});

  const crm_plantillas = [
    {id: 1, proyecto_id: "climatizacion", segmento: "General", n: 1, asunto: "Climatización para {empresa}: ahorro desde el primer mes", cuerpo: "Hola, {nombre}:\n\nSoy Carlos, de Empresa Demo. Instalamos climatización eficiente en negocios como {empresa}, con estudio previo gratuito y plazos cerrados.\n\n¿Te parece si te llamo esta semana y vemos si encaja?\n\nUn saludo,", actualizado: ts(-10)},
    {id: 2, proyecto_id: "climatizacion", segmento: "General", n: 2, asunto: "Te dejo nuestro catálogo, {nombre}", cuerpo: "Hola, {nombre}:\n\nTe adjunto el catálogo con equipos y precios de instalación. Si me dices los metros y el uso del local, te preparo una propuesta en 24 horas.\n\nUn saludo,", actualizado: ts(-10)},
    {id: 3, proyecto_id: "climatizacion", segmento: "General", n: 3, asunto: "Último correo, {nombre}", cuerpo: "Hola, {nombre}:\n\nNo quiero insistir más. Si en algún momento necesitáis climatización o mantenimiento para {empresa}, aquí estoy.\n\nUn saludo,", actualizado: ts(-10)},
  ];
  const gastos = [
    {id: 1, fecha: d(-25), proveedor: "Publicidad Online (ejemplo)", nif_proveedor: null, numero: "A-2291", concepto: "Campaña en redes sociales", categoria: "Publicidad y marketing", proyecto_id: "climatizacion", base: 450, iva_pct: 21, irpf_pct: 0, deducible_pct: 100, estado: "pagado", recurrente_id: null, periodo: null, notas: null, gasto_pct: 100},
    {id: 2, fecha: d(-18), proveedor: "Software de gestión (ejemplo)", nif_proveedor: null, numero: "SW-118", concepto: "Licencias del mes", categoria: "Software y suscripciones", proyecto_id: null, base: 89, iva_pct: 21, irpf_pct: 0, deducible_pct: 100, estado: "pagado", recurrente_id: null, periodo: null, notas: null, gasto_pct: 100},
    {id: 3, fecha: d(-9), proveedor: "Viajes Comerciales (ejemplo)", nif_proveedor: null, numero: "V-77", concepto: "Visitas a clientes · kilometraje", categoria: "Desplazamientos y dietas", proyecto_id: "mantenimiento", base: 132, iva_pct: 0, irpf_pct: 0, deducible_pct: 100, estado: "pagado", recurrente_id: null, periodo: null, notas: null, gasto_pct: 100},
  ];
  const facturas = [
    {id: 1, numero: "2026/D-1", fecha: d(-17), cliente: "Empresa Demo S.L.", cuenta: "Empresa Demo", concepto: "Comisiones de ventas cerradas", tipo: "liquidacion", base: 875, irpf_pct: 7, iva_pct: 21, estado: "cobrada", fecha_cobro: d(-5), notas: null, pdf: null, venta_ids: [901, 902], rectifica_id: null},
  ];
  return {crm_perfiles, crm_proyectos, crm_miembros, crm_productos, crm_catalogo, crm_catalogo_neta, crm_leads, crm_actividad, crm_presupuestos, crm_compras, ventas, crm_reuniones,
    crm_objetivos, crm_plantillas, gastos, gastos_recurrentes: [], impuestos: [], facturas, crm_documentos: [], crm_pedidos_web: []};
};
