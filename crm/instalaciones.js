/* Instalaciones (doc sistemas/50): control interno de lo que montamos (CRM + ERP + Agenda, agencias de IA, webs).
   Solo dirección; «Solo lectura» no la ve. No va en la demo ni en los CRM que se venden.
   No guarda contraseñas ni datos de los clientes del cliente, y NO apaga ni enciende nada: el interruptor real es el paso 2.
   Tablas: crm_instalaciones y crm_instalaciones_historial (este lo escribe la base de datos y no se puede borrar). */
(function () {
  "use strict";
  if (window.CDV_DEMO) return;
  const TIPOS = ["CRM + ERP + Agenda", "CRM a medida", "Agencia de IA", "Web", "Otros"], ESTADOS = ["En preparación", "En pruebas", "Funcionando", "Parada", "De baja"];
  const ALOJ = ["Sin decidir", "CDV by JCerezo", "Cuenta del cliente"], ACCESO = ["Activa", "Solo consulta", "Apagada"], AVISO_DIAS = 7;
  const CAMPO = {nombre: "Nombre", tipo: "Tipo", ambito: "De quién es", lead_id: "Ficha del cliente", cliente: "Cliente", version: "Versión", estado: "Estado", alojamiento: "Alojamiento", url: "Dirección web", usuarios: "Usuarios", fecha_instalacion: "Instalación", proxima_revision: "Próxima revisión", renovacion: "Renovación", cuota: "Cuota", cuota_siguiente: "Cuota siguiente", cuota_cambio: "Cambio de cuota", notas: "Notas", acceso: "Interruptor", interruptor_conectado: "Interruptor conectado"};
  let demos = [], visitas = [], errorDemos = null;
  let ins = null, cargando = false, error = null, filtro = "Todas", verBajas = false, modo = "filas";
  try { modo = localStorage.getItem("cdv_inst_modo") || "filas"; } catch (e) {}
  const veo = () => esDir() && !esLector();

  async function cargar() {
    if (cargando || !veo()) return; cargando = true;
    const [r, d, v] = await Promise.all([sb.from("crm_instalaciones").select("*").order("nombre"), sb.from("demo_enlaces").select("*").order("caduca"), sb.from("demo_visitas").select("enlace_id, ultimo, segundos")]);
    errorDemos = d.error ? d.error.message : v.error ? v.error.message : null; visitas = v.data || [];
    demos = (d.data || []).filter(e => !e.interno && !/\(ignorar\)/i.test(e.empresa || ""));   // el enlace interno de Javier para reuniones no cuenta como enviado
    error = r.error ? r.error.message : null; ins = r.error ? [] : r.data || []; cargando = false;
    if (vista === "instalaciones") render();
  }
  window.cargarInstalaciones = cargar;
  const fL = (s) => { const f = aFecha(s); return f ? f.toLocaleDateString("es-ES", {day: "numeric", month: "short", year: "numeric"}) : "—"; };
  const viva = (i) => i.estado !== "De baja";
  // Avisos: revisión, renovación o cambio de cuota en los próximos 7 días, o ya pasados
  const avisos = (i) => !viva(i) ? [] : [["proxima_revision", "Revisión"], ["renovacion", "Renovación"], ["cuota_cambio", "Cambio de cuota a " + eur(i.cuota_siguiente)]]
    .filter(([k]) => i[k] && difDias(i[k]) <= AVISO_DIAS).map(([k, t]) => ({i, k, t, f: i[k]}));
  const todosAvisos = () => (ins || []).flatMap(avisos).sort((a, b) => a.f.localeCompare(b.f));
  window.instalacionesAvisos = () => veo() ? todosAvisos().length : 0;
  const quienEs = (i) => { const l = i.lead_id && leads.find(x => x.id === i.lead_id); return l ? nombreLead(l) : i.cliente; };
  const nombreLead = (l) => l.empresa || l.contacto || "Cliente " + l.id;
  const PIL = {"Funcionando": "p-ok", "En pruebas": "p-aviso", "Parada": "p-mal"};

  function interruptor(i) {
    if (i.tipo === "CRM a medida") return `<div style="border-top:1px solid var(--linea);padding-top:10px"><div class="etiq">Interruptor</div><small style="color:var(--texto3)">No lleva: es un CRM a medida, fuera del producto que vendemos.</small></div>`;
    const nota = i.alojamiento === "Cuenta del cliente" ? "No se podrá apagar: está en la cuenta del cliente." : "Todavía sin conectar: no apaga ni enciende nada.";
    return `<div style="border-top:1px solid var(--linea);padding-top:10px"><div class="etiq">Interruptor</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0">${ACCESO.map(a => `<button type="button" class="chip" disabled aria-pressed="false" style="opacity:.45;cursor:not-allowed">${a}</button>`).join("")}</div>
      <small style="color:var(--texto3)">${nota}</small></div>`;
  }
  function ficha(i) {
    const li = (t, v, cl = "") => v ? `<li><span class="crece">${t}</span><span class="${cl}" style="text-align:right;overflow-wrap:anywhere">${v}</span></li>` : "";
    const fecha = (k) => i[k] ? [fL(i[k]), "paso " + (viva(i) ? estadoPaso(i[k]) : "")] : ["", ""];
    const [rv, rc] = fecha("proxima_revision"), [nv, nc] = fecha("renovacion"), q = quienEs(i);
    return `<div class="bloque" data-inst="${i.id}"${viva(i) ? "" : ' style="opacity:.6"'}><div class="bloque-cab"><h3>${esc(i.nombre)}</h3><span style="white-space:nowrap"><button class="btn-texto" data-inst-hist="${i.id}">Historial</button> <button class="btn-texto" data-inst-editar="${i.id}">Editar</button></span></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap"><span class="pildora ${PIL[i.estado] || "p-neutro"}">${esc(i.estado)}</span><span class="pildora p-neutro">${esc(i.tipo)}</span>${i.ambito === "Propia" ? `<span class="pildora p-neutro">Interna</span>` : ""}</div>
      <ul class="lista">${li("Cliente", i.ambito === "Cliente" ? esc(q || "Sin indicar") : "")}${li("Versión", esc(i.version || ""))}${li("Alojada en", i.alojamiento === "Sin decidir" ? "" : esc(i.alojamiento))}
      ${li("Usuarios", i.usuarios == null ? "" : String(i.usuarios))}${li("Instalada", i.fecha_instalacion ? fL(i.fecha_instalacion) : "")}${li("Próxima revisión", rv, rc)}${li("Renovación", nv, nc)}
      ${li("Cuota mensual, sin IVA", i.cuota == null ? "" : eur(i.cuota))}${li("Pasa a " + eur(i.cuota_siguiente), i.cuota_cambio ? fL(i.cuota_cambio) : "", "paso " + estadoPaso(i.cuota_cambio))}
      ${i.url && /^https?:\/\//i.test(i.url) ? li("Web", `<a href="${esc(i.url)}" target="_blank" rel="noopener noreferrer" style="color:var(--oro-claro)">${esc(i.url.replace(/^https?:\/\//i, ""))}</a>`) : ""}</ul>
      ${i.cuota_cambio && viva(i) && difDias(i.cuota_cambio) <= 0 ? `<button class="btn" data-inst-cuota="${i.id}">Aplicar la cuota de ${eur(i.cuota_siguiente)}</button>` : ""}
      ${i.notas ? `<div style="font-size:12.5px;color:var(--texto3);white-space:pre-line">${esc(i.notas)}</div>` : ""}${i.ambito === "Cliente" ? interruptor(i) : ""}</div>`;
  }
  // Vista en filas: una línea por instalación, para llevar el control de un vistazo
  function filas(l, cliente) {
    const f = (i, k) => i[k] ? `<span class="paso ${viva(i) ? estadoPaso(i[k]) : ""}" style="white-space:nowrap">${fL(i[k])}</span>` : "—";
    const falta = (i) => { const ls = String(i.notas || "").split("\n"), x = ls.find(t => /^falta/i.test(t.trim())) || ls[0] || ""; return x.replace(/^falta[^:]*:\s*/i, ""); };
    return `<div class="tabla-env"><table class="tabla-lista"><thead><tr><th>Instalación</th><th>Estado</th>${cliente ? "<th>Cliente</th>" : ""}<th>Revisión</th>${cliente ? `<th>Renovación</th><th class="num">Usuarios</th><th class="num">Cuota/mes</th>` : ""}<th>Falta / notas</th><th></th></tr></thead><tbody>
      ${l.map(i => `<tr class="clic" data-inst="${i.id}" data-inst-editar="${i.id}" tabindex="0"${viva(i) ? "" : ' style="opacity:.6"'}><td><b style="font-weight:500">${esc(i.nombre)}</b><small style="display:block;color:var(--texto3)">${esc(i.tipo)}${i.version ? " · " + esc(i.version) : ""}</small></td><td><span class="pildora ${PIL[i.estado] || "p-neutro"}" style="white-space:nowrap">${esc(i.estado)}</span></td>
        ${cliente ? `<td>${esc(quienEs(i) || "—")}</td>` : ""}<td>${f(i, "proxima_revision")}</td>
        ${cliente ? `<td>${f(i, "renovacion")}</td><td class="num">${i.usuarios ?? "—"}</td><td class="num" style="white-space:nowrap">${i.cuota == null ? "—" : eur(i.cuota)}${i.cuota_cambio ? `<small style="display:block;font-size:11.5px;color:var(${viva(i) && difDias(i.cuota_cambio) <= AVISO_DIAS ? "--aviso" : "--texto3"})">${eur(i.cuota_siguiente)} el ${fF(i.cuota_cambio)}</small>` : ""}</td>` : ""}
        <td style="min-width:170px;max-width:420px;font-size:12.5px;color:var(--texto2)" title="${esc(i.notas || "")}"><span style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(falta(i)) || "—"}</span></td><td><button class="btn-texto" data-inst-hist="${i.id}">Historial</button></td></tr>`).join("")}</tbody></table></div>`;
  }
  // Demos: los enlaces creados desde la ficha de cada contacto (crm/demos.js). Aquí solo se listan; no hay datos nuevos
  const vigente = (e) => e.activo && new Date(e.caduca) > new Date();
  function vDemos() {
    if (errorDemos) return `<div class="vacia">No se pudieron cargar las demos: ${esc(errorDemos)}</div>`;
    if (!demos.length) return `<div class="vacia">Todavía no hay demos enviadas. Se crean en la ficha del contacto, en «Demo personal».</div>`;
    const ls = [...demos.filter(vigente), ...demos.filter(e => !vigente(e)).reverse()];
    return `<div class="tabla-env"><table class="tabla-lista"><thead><tr><th>A quién</th><th>Estado</th><th>Creada</th><th>Caduca</th><th>¿La ha abierto?</th><th>Última visita</th><th></th></tr></thead><tbody>
      ${ls.map(e => { const l = leads.find(x => x.id === e.lead_id), vs = visitas.filter(v => v.enlace_id === e.id), seg = vs.reduce((t, v) => t + (v.segundos || 0), 0), ult = vs.map(v => v.ultimo).sort().pop(), viva = vigente(e), dias = difDias(fechaISO(new Date(e.caduca)));
        const quien = (l && l.empresa) || e.empresa || "Sin nombre", det = l ? [l.contacto !== quien ? l.contacto : "", l.cargo].filter(Boolean).join(" · ") : "Contacto borrado";
        return `<tr data-demo="${e.id}"${l ? ` class="clic" data-demo-lead="${l.id}" tabindex="0"` : ""}${viva ? "" : ' style="opacity:.6"'}><td><b style="font-weight:500">${esc(quien)}</b>${det ? `<small style="display:block;color:var(--texto3)">${esc(det)}</small>` : ""}</td>
          <td><span class="pildora ${viva ? "p-ok" : "p-neutro"}">${viva ? "Activa" : e.activo ? "Caducada" : "Desactivada"}</span></td><td style="white-space:nowrap">${fL(fechaISO(new Date(e.creado)))}</td>
          <td style="white-space:nowrap">${fL(fechaISO(new Date(e.caduca)))}${viva ? `<small style="display:block;color:var(${dias <= 2 ? "--aviso" : "--texto3"})">${dias === 0 ? "caduca hoy" : dias === 1 ? "queda 1 día" : `quedan ${dias} días`}</small>` : ""}</td>
          <td>${vs.length ? `${vs.length} ${vs.length === 1 ? "vez" : "veces"} · ${seg < 60 ? "menos de 1 min" : Math.round(seg / 60) + " min"}` : `<span style="color:var(${viva ? "--aviso" : "--texto3"})">Sin abrir</span>`}</td>
          <td style="white-space:nowrap">${ult ? new Date(ult).toLocaleString("es-ES", {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"}) : "—"}</td>
          <td style="white-space:nowrap">${viva ? `<button class="btn-texto" data-demo-copia="${e.id}">Copiar enlace</button>` : ""}${e.activo ? ` <button class="btn-texto" data-demo-mas="${e.id}">+7 días</button>` : ""}</td></tr>`; }).join("")}</tbody></table></div>
      <p style="font-size:12px;color:var(--texto3);margin-top:10px">Salen solas al crear el enlace en la ficha del contacto. Pulsa una fila para abrir su ficha.</p>`;
  }
  window.vInstalaciones = function () {
    const cab = (sub, der = "") => `<div class="cabecera"><div><h2>Instalaciones</h2><div class="sub">${sub}</div></div>${der}</div>`;
    if (!veo()) return cab("Solo para dirección.");
    if (ins === null) { cargar(); return cab("Cargando…"); }
    if (error) return cab("No se pudieron cargar: " + esc(error));
    const ls = ins.filter(i => (verBajas || viva(i)) && (filtro === "Todas" || i.tipo === filtro)), av = todosAvisos(), cli = ins.filter(i => i.ambito === "Cliente" && viva(i)), fun = cli.filter(i => i.estado === "Funcionando");
    const cifra = (t, n, d, c = "") => `<div class="cifra ${c}"><div class="etiq">${t}</div><div class="num">${n}</div><div class="det">${d}</div></div>`;
    return cab("Lo que montamos a clientes y lo nuestro · solo lo ve la dirección", `<div class="filtros">${[["filas", "Filas"], ["fichas", "Fichas"]].map(([k, t]) => `<button class="chip" data-inst-modo="${k}" aria-pressed="${modo === k}">${t}</button>`).join("")}<button class="chip" data-inst-bajas aria-pressed="${verBajas}">Ver bajas</button><button class="btn btn-oro" data-inst-nueva>+ Nueva instalación</button></div>`) +
      `<div class="cifras">${cifra("De clientes", cli.length, `${fun.length} funcionando`)}${cifra("Cuotas al mes", eur(fun.reduce((s, i) => s + (+i.cuota || 0), 0)), "sin IVA · clientes funcionando")}${cifra("Internas", ins.filter(i => i.ambito === "Propia" && viva(i)).length, "no cuentan como ventas")}${cifra("Avisos", av.length, `próximos ${AVISO_DIAS} días o atrasados`, av.length ? "alerta" : "")}</div>
      ${av.length ? `<div class="bloque" style="margin-bottom:16px"><div class="bloque-cab"><h3>Avisos</h3><span class="cnt">${av.length}</span></div><ul class="lista">${av.map(a => `<li><span class="crece" data-inst-editar="${a.i.id}" role="button" tabindex="0" style="cursor:pointer"><b style="font-weight:500">${esc(a.i.nombre)}</b><small>${a.t}</small></span><span class="paso ${estadoPaso(a.f)}" style="white-space:nowrap">${rel(a.f)}</span></li>`).join("")}</ul></div>` : ""}
      <div class="filtros" style="margin-bottom:14px;flex-wrap:wrap">${["Todas", ...TIPOS, "Demos"].map(t => `<button class="chip" data-inst-tipo="${esc(t)}" aria-pressed="${filtro === t}">${esc(t)}${t === "Demos" && demos.length ? ` (${demos.filter(vigente).length} ${demos.filter(vigente).length === 1 ? "activa" : "activas"})` : ""}</button>`).join("")}</div>
      ${filtro === "Demos" ? vDemos() : [["De clientes", "Cliente"], ["Internas", "Propia"]].map(([t, a]) => [t, ls.filter(i => i.ambito === a)]).filter(([, l]) => l.length).map(([t, l]) => `<div class="etiq" style="margin:18px 0 8px">${t}</div>${modo === "filas" ? filas(l, t === "De clientes") : `<div class="rejilla-clientes" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr));align-items:start">${l.map(ficha).join("")}</div>`}`).join("") || `<div class="vacia">${ins.length ? "Ninguna instalación con ese filtro." : "Todavía no hay instalaciones."}</div>`}`;
  };

  const op = (arr, v) => arr.map(x => `<option ${x === v ? "selected" : ""}>${esc(x)}</option>`).join("");
  function abrir(i) {
    const n = i || {tipo: TIPOS[0], ambito: "Cliente", estado: "En preparación", alojamiento: "Sin decidir"}, v = (k) => esc(n[k] ?? "");
    const c = (id, t, html) => `<div class="campo"><label for="i-${id}">${t}</label>${html}</div>`, inp = (id, t, k, ty = "text", x = "") => c(id, t, `<input id="i-${id}" type="${ty}" value="${v(k)}" ${x}>`);
    const din = 'min="0" step="0.01" inputmode="decimal"';
    modal(`<h3 style="margin-top:0">${i ? esc(i.nombre) : "Nueva instalación"}</h3><div class="rejilla-campos">
      ${inp("nombre", "Nombre", "nombre", "text", "required")}${c("tipo", "Tipo", `<select id="i-tipo">${op(TIPOS, n.tipo)}</select>`)}
      ${c("ambito", "De quién es", `<select id="i-ambito">${op(["Cliente", "Propia"], n.ambito)}</select>`)}
      <div class="campo" id="i-caja-cliente"><label for="i-cliente">Cliente (elige uno del CRM o escríbelo)</label><input id="i-cliente" list="i-clientes" autocomplete="off" value="${esc(i ? quienEs(i) || "" : "")}"><datalist id="i-clientes">${[...new Set(leads.map(nombreLead))].sort((a, b) => a.localeCompare(b, "es")).map(x => `<option value="${esc(x)}">`).join("")}</datalist></div>
      ${c("estado", "Estado", `<select id="i-estado">${op(ESTADOS, n.estado)}</select>`)}${inp("version", "Versión", "version")}
      ${c("aloj", "Alojada en", `<select id="i-aloj">${op(ALOJ, n.alojamiento)}</select>`)}${inp("url", "Dirección web", "url", "url", 'placeholder="https://"')}
      ${inp("usuarios", "Usuarios contratados", "usuarios", "number", 'min="0" step="1"')}${inp("inst", "Fecha de instalación", "fecha_instalacion", "date")}
      ${inp("rev", "Próxima revisión", "proxima_revision", "date")}${inp("ren", "Renovación", "renovacion", "date")}
      ${inp("cuota", "Cuota mensual, sin IVA (€)", "cuota", "number", din)}${inp("cuota2", "Cuota siguiente (€)", "cuota_siguiente", "number", din)}${inp("cambio", "Cuándo cambia la cuota", "cuota_cambio", "date")}</div>
      <div class="campo" id="i-caja-motivo" style="margin-top:12px" hidden><label for="i-motivo">Motivo del cambio de estado</label><input id="i-motivo"></div>
      <div class="campo" style="margin-top:12px"><label for="i-notas">Notas (sin contraseñas)</label><textarea id="i-notas" rows="3">${v("notas")}</textarea></div>`, () => guardar(i), i ? "Guardar" : "Crear");
    const est = $("#i-estado"), amb = $("#i-ambito");
    const pinta = () => { $("#i-caja-motivo").hidden = !i || est.value === i.estado; $("#i-caja-cliente").hidden = amb.value === "Propia"; };
    est.onchange = amb.onchange = pinta; pinta();
  }
  async function guardar(i) {
    if (!veo()) return "Solo la dirección puede guardar.";
    const t = (s) => $(s).value.trim() || null, num = (s) => $(s).value === "" ? null : +$(s).value, nombre = t("#i-nombre"), estado = $("#i-estado").value, ambito = $("#i-ambito").value;
    if (!nombre) return "Pon un nombre.";
    const cambia = i && estado !== i.estado, motivo = cambia ? t("#i-motivo") : null; if (cambia && !motivo) return "Escribe el motivo del cambio de estado.";
    const url = t("#i-url"); if (url && !/^https?:\/\//i.test(url)) return "La dirección web tiene que empezar por https://";
    const cuota_siguiente = num("#i-cuota2"), cuota_cambio = t("#i-cambio"); if ((cuota_siguiente === null) !== (cuota_cambio === null)) return "Para programar el cambio de cuota hacen falta el importe y la fecha.";
    const cliente = ambito === "Cliente" ? t("#i-cliente") : null, iguales = cliente ? leads.filter(l => nombreLead(l).trim().toLowerCase() === cliente.toLowerCase()) : [];
    const previo = i && i.lead_id && iguales.find(l => l.id === i.lead_id), l = previo || iguales.find(x => x.etapa === GANADO) || iguales[0];
    const fila = {nombre, tipo: $("#i-tipo").value, ambito, cliente, lead_id: l ? l.id : null, version: t("#i-version"), estado, motivo, alojamiento: $("#i-aloj").value, url, usuarios: num("#i-usuarios"), fecha_instalacion: t("#i-inst"), proxima_revision: t("#i-rev"), renovacion: t("#i-ren"), cuota: num("#i-cuota"), cuota_siguiente, cuota_cambio, notas: t("#i-notas"), actualizado: new Date().toISOString()};
    const {error: e} = i ? await sb.from("crm_instalaciones").update(fila).eq("id", i.id) : await sb.from("crm_instalaciones").insert(fila);
    if (e) return "No se pudo guardar: " + e.message;
    await cargar(); aviso("Guardado");
  }
  async function historial(i) {
    const {data, error: e} = await sb.from("crm_instalaciones_historial").select("*").eq("instalacion_id", i.id).order("id", {ascending: false}); if (e) return fallo(e, "No se pudo cargar el historial");
    const val = (k, x) => x === null || x === undefined || x === "" ? "vacío" : typeof x === "boolean" ? (x ? "sí" : "no") : /^cuota(_siguiente)?$/.test(k) ? eur(x) : /^(cuota_cambio|renovacion|proxima_revision|fecha_instalacion)$/.test(k) ? fL(x) : k === "lead_id" ? "n.º " + x : String(x);
    const quien = (u) => { const p = perfiles.find(x => x.id === u); return p ? p.nombre : u ? "Usuario" : "Carga inicial"; };
    modal(`<h3 style="margin-top:0">Historial · ${esc(i.nombre)}</h3><ul class="lista">${(data || []).map(h => `<li><span class="crece">${h.cambios.alta ? `<b style="font-weight:500">Alta</b> · ${esc(h.cambios.alta)}` : Object.entries(h.cambios).map(([k, c]) => `<div><b style="font-weight:500">${esc(CAMPO[k] || k)}:</b> ${esc(val(k, c.antes))} → ${esc(val(k, c.despues))}</div>`).join("")}
      ${h.motivo ? `<div>Motivo: ${esc(h.motivo)}</div>` : ""}<small>${new Date(h.fecha).toLocaleString("es-ES", {dateStyle: "medium", timeStyle: "short"})} · ${esc(quien(h.quien))}</small></span></li>`).join("") || "<li>Sin cambios.</li>"}</ul>
      <p style="font-size:12px;color:var(--texto3)">Lo escribe la base de datos. No se puede cambiar ni borrar.</p>`, async () => {}, "Cerrar");
    $("#capa [data-cerrar]").style.display = "none";
  }
  window.enlazarInstalaciones = function (m) {
    const busca = (id) => ins.find(x => x.id === +id);
    m.querySelectorAll("[data-inst-nueva]").forEach(b => b.onclick = () => abrir(null));
    m.querySelectorAll("[data-inst-editar]").forEach(b => { b.onclick = () => abrir(busca(b.dataset.instEditar)); if (b.tagName !== "BUTTON") b.onkeydown = (e) => { if (e.key === "Enter" && e.target === b) b.onclick(); }; });
    m.querySelectorAll("[data-inst-hist]").forEach(b => b.onclick = (e) => { e.stopPropagation(); historial(busca(b.dataset.instHist)); });
    m.querySelectorAll("[data-inst-tipo]").forEach(b => b.onclick = () => { filtro = b.dataset.instTipo; render(); });
    m.querySelectorAll("[data-demo-lead]").forEach(b => { b.onclick = () => abrirLead(+b.dataset.demoLead); b.onkeydown = (e) => { if (e.key === "Enter" && e.target === b) b.onclick(); }; });
    m.querySelectorAll("[data-demo-copia]").forEach(b => b.onclick = async (ev) => {
      ev.stopPropagation(); const u = "https://agenda.cdvbyjcerezo.com/demo/?d=" + demos.find(x => x.id === b.dataset.demoCopia).token;
      try { await navigator.clipboard.writeText(u); aviso("Enlace copiado"); } catch (x) { prompt("Copia el enlace:", u); }
    });
    m.querySelectorAll("[data-demo-mas]").forEach(b => b.onclick = async (ev) => {
      ev.stopPropagation(); const d = demos.find(x => x.id === b.dataset.demoMas), f = new Date(Math.max(Date.now(), new Date(d.caduca).getTime())); f.setDate(f.getDate() + 7); b.disabled = true;
      const {error: e} = await sb.from("demo_enlaces").update({caduca: f.toISOString(), aviso_caduca: null}).eq("id", d.id);
      if (e) fallo(e, "No se pudo alargar"); else aviso("Demo alargada hasta el " + fL(fechaISO(f)));
      await cargar();
    });
    m.querySelectorAll("[data-inst-modo]").forEach(b => b.onclick = () => { modo = b.dataset.instModo; try { localStorage.setItem("cdv_inst_modo", modo); } catch (e) {} render(); });
    m.querySelectorAll("[data-inst-bajas]").forEach(b => b.onclick = () => { verBajas = !verBajas; render(); });
    m.querySelectorAll("[data-inst-cuota]").forEach(b => b.onclick = async () => {
      const i = busca(b.dataset.instCuota); b.disabled = true;
      const {error: e} = await sb.from("crm_instalaciones").update({cuota: i.cuota_siguiente, cuota_siguiente: null, cuota_cambio: null, motivo: null, actualizado: new Date().toISOString()}).eq("id", i.id);
      if (e) fallo(e, "No se pudo cambiar la cuota"); else aviso("Cuota actualizada en la ficha. Recuerda cambiarla también en la factura");
      await cargar();
    });
  };
})();
