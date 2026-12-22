/* Proveedores (doc 45): fabricantes y proveedores con sus contactos y asuntos pendientes.
   Separado de los leads: no cuenta en embudo, previsión, ventas ni informes. Solo dirección (y «Solo lectura», sin cambiar nada).
   Tablas: crm_proveedores, crm_proveedores_contactos y crm_proveedores_asuntos. */
(function () {
  "use strict";
  const ESTADOS = ["Por hacer", "Esperando respuesta", "Hecho"], TIPOS = ["Fabricante", "Proveedor", "Distribuidor", "Servicios"];
  const DEMO = !!window.CDV_DEMO, EMPRESAS = DEMO ? ["Empresa Demo"] : ["INDUVEC", "CDV by JCerezo"];
  let provs = null, contactos = [], asuntos = [], cargando = false, error = null, buscar = "", verArch = false, verHechos = false;

  async function cargar() {
    if (cargando) return; cargando = true;
    const r = await Promise.all([sb.from("crm_proveedores").select("*").order("nombre"), sb.from("crm_proveedores_contactos").select("*").order("id"), sb.from("crm_proveedores_asuntos").select("*").order("id")]);
    const e = r.find(x => x.error); error = e ? e.error.message : null;
    provs = e ? [] : r[0].data || []; contactos = e ? [] : r[1].data || []; asuntos = e ? [] : r[2].data || [];
    cargando = false;
    if (vista === "proveedores") render();
  }
  window.cargarProveedores = cargar;
  const activo = (id) => (provs || []).some(p => p.id === id && p.activo !== false);
  const abiertos = () => asuntos.filter(a => a.estado !== "Hecho" && activo(a.proveedor_id));
  window.proveedoresPendientes = () => abiertos().filter(a => a.fecha && difDias(a.fecha) <= 0).length;
  const porFecha = (a, b) => (a.fecha || "9").localeCompare(b.fecha || "9") || a.id - b.id;
  const deProv = (l, id) => l.filter(x => x.proveedor_id === id);
  // Contacto que recibe los pedidos de un fabricante: el primero de su ficha que tenga correo
  window.contactoProveedor = (nombre) => { const n = (t) => String(t || "").trim().toLowerCase(), p = (provs || []).find(x => x.activo !== false && n(x.nombre) === n(nombre)), cs = p ? deProv(contactos, p.id) : []; return cs.find(c => c.email) || cs[0] || null; };
  const tel = (t) => String(t).replace(/\([^)]*\)/g, "").replace(/[^\d+]/g, "");

  function filaAsunto(a, conProv) {
    const p = provs.find(x => x.id === a.proveedor_id) || {}, c = contactos.find(x => x.id === a.contacto_id);
    return `<li style="align-items:flex-start">${esLector() ? "" : `<input type="checkbox" data-asu-hecho="${a.id}" ${a.estado === "Hecho" ? "checked" : ""} aria-label="Marcar como hecho: ${esc(a.asunto)}" style="width:18px;height:18px;margin-top:2px;flex:none;accent-color:var(--oro)">`}
      <span class="crece" ${esLector() ? "" : `data-asu="${a.id}" role="button" tabindex="0" style="cursor:pointer"`}><b style="font-weight:500${a.estado === "Hecho" ? ";text-decoration:line-through;opacity:.6" : ""}">${conProv ? esc(p.nombre) + " · " : ""}${esc(a.asunto)}</b>
      <small>${esc(a.estado)}${c ? " · " + esc(c.nombre) : ""}${a.notas ? " · " + esc(a.notas) : ""}</small></span>
      <span class="paso ${a.estado === "Hecho" ? "" : estadoPaso(a.fecha)}" style="white-space:nowrap">${a.fecha ? rel(a.fecha) : "sin fecha"}</span></li>`;
  }
  function ficha(p) {
    const cs = deProv(contactos, p.id), as = deProv(asuntos, p.id).filter(a => verHechos || a.estado !== "Hecho").sort(porFecha);
    return `<div class="bloque" data-prov="${p.id}"${p.activo === false ? ' style="opacity:.6"' : ""}><div class="bloque-cab"><h3>${esc(p.nombre)}</h3><span style="white-space:nowrap">${DEMO || !window.enlazarDocsGestion ? "" : `<button class="btn-texto" data-prov-docs="${p.id}">Documentos</button> `}${esLector() ? "" : `<button class="btn-texto" data-prov-editar="${p.id}">Editar</button>`}</span></div>
      <div><span class="pildora p-neutro">${esc(p.tipo)}</span>${DEMO ? "" : ` <span class="pildora p-neutro">${esc(p.empresa)}</span>`}${p.activo === false ? ` <span class="pildora p-neutro">Archivado</span>` : ""}${p.ubicacion ? ` <small style="color:var(--texto2)">${esc(p.ubicacion)}</small>` : ""}</div>
      ${p.productos ? `<div style="font-size:13px;color:var(--texto2)">${esc(p.productos)}</div>` : ""}
      <div class="etiq">Contactos</div><ul class="lista">${cs.map(c => `<li><span class="crece"><b style="font-weight:500">${esc(c.nombre)}</b>${c.zona ? ` <span class="pildora p-neutro">${esc(c.zona)}</span>` : ""}<small>${esc(c.cargo || "")}</small>
        <small style="overflow-wrap:anywhere">${c.telefono ? `<a href="tel:${esc(tel(c.telefono))}" style="color:var(--oro-claro)">${esc(c.telefono)}</a>` : ""}${c.telefono && c.email ? " · " : ""}${c.email ? `<a href="mailto:${esc(c.email)}" style="color:var(--oro-claro)">${esc(c.email)}</a>` : ""}</small></span></li>`).join("") || "<li>Sin contactos.</li>"}</ul>
      <div class="bloque-cab"><div class="etiq">Asuntos</div>${esLector() ? "" : `<button class="btn-texto" data-asu-nuevo="${p.id}">+ Asunto</button>`}</div>
      <ul class="lista">${as.map(a => filaAsunto(a)).join("") || "<li>Nada pendiente.</li>"}</ul>
      ${p.notas ? `<div style="font-size:12.5px;color:var(--texto3)">${esc(p.notas)}</div>` : ""}</div>`;
  }
  window.vProveedores = function () {
    if (provs === null) { cargar(); return `<div class="cabecera"><div><h2>Proveedores</h2><div class="sub">Cargando…</div></div></div>`; }
    if (error) return `<div class="cabecera"><div><h2>Proveedores</h2><div class="sub">No se pudieron cargar: ${esc(error)}</div></div></div>`;
    const q = buscar.toLowerCase(), casa = (p) => !q || [p.nombre, p.productos, p.ubicacion, ...deProv(contactos, p.id).map(c => c.nombre + " " + (c.email || "")), ...deProv(asuntos, p.id).map(a => a.asunto)].join(" ").toLowerCase().includes(q);
    const ls = provs.filter(p => (verArch || p.activo !== false) && casa(p)), ids = new Set(ls.map(p => p.id)), ab = abiertos().filter(a => ids.has(a.proveedor_id)).sort(porFecha), n = window.proveedoresPendientes();
    return `<div class="cabecera"><div><h2>Proveedores</h2><div class="sub">Fabricantes y proveedores · no son clientes: no cuentan en el pipeline, las ventas ni los informes${n ? ` · <b style="color:var(--aviso)">${n} ${n === 1 ? "asunto" : "asuntos"} para hoy o ${n === 1 ? "atrasado" : "atrasados"}</b>` : ""}</div></div>
      <div class="filtros"><button class="chip" data-prov-hechos aria-pressed="${verHechos}">Ver hechos</button><button class="chip" data-prov-arch aria-pressed="${verArch}">Ver archivados</button>
      <input class="entrada buscar" id="prov-buscar" type="search" placeholder="Buscar" aria-label="Buscar proveedores" value="${esc(buscar)}" style="max-width:200px">${esLector() ? "" : `<button class="btn btn-oro" data-prov-nuevo>+ Nuevo proveedor</button>`}</div></div>
      <div class="bloque" style="margin-bottom:16px"><div class="bloque-cab"><h3>Asuntos pendientes</h3><span class="cnt">${ab.length}</span></div><ul class="lista">${ab.map(a => filaAsunto(a, true)).join("") || "<li>Nada pendiente con los proveedores.</li>"}</ul></div>
      <div class="rejilla-clientes" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,340px),1fr));align-items:start">${ls.map(ficha).join("") || `<div class="vacia">${provs.length ? "Ningún proveedor coincide." : "Todavía no hay proveedores."}</div>`}</div>`;
  };

  const op = (arr, v) => arr.map(x => `<option ${x === v ? "selected" : ""}>${esc(x)}</option>`).join("");
  const filaContacto = (c) => `<div class="prov-con" data-con="${c.id || ""}" style="border:1px solid var(--linea);border-radius:8px;padding:10px;margin-bottom:8px"><div class="rejilla-campos">
    ${[["nombre", "Nombre", "text"], ["cargo", "Cargo", "text"], ["zona", "País / zona", "text"], ["telefono", "Teléfono", "tel"], ["email", "Correo", "email"]].map(([k, t, ty]) => `<label class="campo"><span class="etiq">${t}</span><input class="entrada" data-c="${k}" type="${ty}" value="${esc(c[k] || "")}"></label>`).join("")}
    </div><button type="button" class="btn-texto" data-con-quitar>Quitar contacto</button></div>`;
  function abrirProv(p) {
    const n = p || {empresa: EMPRESAS[0], tipo: "Fabricante", activo: true}, cs = p ? deProv(contactos, p.id) : [{}];
    modal(`<h3 style="margin-top:0">${p ? esc(p.nombre) : "Nuevo proveedor"}</h3><div class="rejilla-campos">
      <div class="campo"><label for="v-nombre">Nombre</label><input id="v-nombre" required value="${esc(n.nombre || "")}"></div>
      <div class="campo"><label for="v-tipo">Tipo</label><select id="v-tipo">${op(TIPOS, n.tipo)}</select></div>
      <div class="campo"${DEMO ? " hidden" : ""}><label for="v-empresa">Empresa</label><select id="v-empresa">${op(EMPRESAS, n.empresa)}</select></div>
      <div class="campo"><label for="v-ubi">País / ciudad</label><input id="v-ubi" value="${esc(n.ubicacion || "")}"></div>
      <div class="campo"><label for="v-web">Web</label><input id="v-web" value="${esc(n.web || "")}"></div>
      <div class="campo"><label for="v-prod">Qué nos suministra</label><input id="v-prod" value="${esc(n.productos || "")}"></div></div>
      <div class="campo" style="margin-top:12px"><label for="v-notas">Notas</label><textarea id="v-notas" rows="2">${esc(n.notas || "")}</textarea></div>
      <div class="bloque-cab" style="margin:12px 0 6px"><div class="etiq">Contactos</div><button type="button" class="btn-texto" id="v-con-mas">+ Añadir contacto</button></div><div id="v-cons">${cs.map(filaContacto).join("")}</div>
      ${p ? `<label style="display:flex;gap:8px;align-items:center;font-size:13px"><input type="checkbox" id="v-arch" ${p.activo === false ? "checked" : ""}> Archivado (no se borra; deja de salir en la lista)</label>` : ""}`, () => guardarProv(p), p ? "Guardar" : "Crear");
    const caja = $("#v-cons");
    caja.onclick = (e) => { const b = e.target.closest("[data-con-quitar]"); if (b) b.closest(".prov-con").remove(); };
    $("#v-con-mas").onclick = () => { caja.insertAdjacentHTML("beforeend", filaContacto({})); caja.lastElementChild.querySelector("input").focus(); };
  }
  async function guardarProv(p) {
    if (esLector()) return "Modo solo lectura: no se puede guardar.";
    const t = (s) => $(s).value.trim() || null, nombre = t("#v-nombre"); if (!nombre) return "Pon el nombre del proveedor.";
    const filas = [...document.querySelectorAll(".prov-con")].map(d => { const o = {id: +d.dataset.con || null}; d.querySelectorAll("[data-c]").forEach(i => o[i.dataset.c] = i.value.trim() || null); return o; }).filter(c => c.id || c.nombre || c.cargo || c.telefono || c.email);
    if (filas.some(c => !c.nombre)) return "Cada contacto necesita un nombre.";
    const fila = {nombre, tipo: $("#v-tipo").value, empresa: $("#v-empresa").value, ubicacion: t("#v-ubi"), web: t("#v-web"), productos: t("#v-prod"), notas: t("#v-notas"), activo: !($("#v-arch") && $("#v-arch").checked), actualizado: new Date().toISOString()};
    let id = p && p.id;
    if (id) { const {error: e} = await sb.from("crm_proveedores").update(fila).eq("id", id); if (e) return "No se pudo guardar: " + e.message; }
    else {
      const {data, error: e} = await sb.from("crm_proveedores").insert(fila).select().single(); if (e) return "No se pudo crear: " + e.message;
      id = data.id;
    }
    const quedan = new Set(filas.map(c => c.id).filter(Boolean)), errs = [];
    for (const c of deProv(contactos, id)) if (!quedan.has(c.id)) { const {error: e} = await sb.from("crm_proveedores_contactos").delete().eq("id", c.id); if (e) errs.push(e.message); }
    for (const c of filas) { const {id: cid, ...datos} = c; const {error: e} = cid ? await sb.from("crm_proveedores_contactos").update(datos).eq("id", cid) : await sb.from("crm_proveedores_contactos").insert({...datos, proveedor_id: id}); if (e) errs.push(e.message); }
    await cargar();
    aviso(errs.length ? "Proveedor guardado, pero falló algún contacto: " + errs[0] : "Guardado", !!errs.length);
  }
  function abrirAsunto(a, provId) {
    const n = a || {proveedor_id: provId, estado: "Por hacer"}, cs = deProv(contactos, n.proveedor_id), p = provs.find(x => x.id === n.proveedor_id);
    modal(`<h3 style="margin-top:0">${a ? "Asunto" : "Nuevo asunto"} · ${esc(p.nombre)}</h3>
      <div class="campo"><label for="u-asunto">Asunto</label><input id="u-asunto" required value="${esc(n.asunto || "")}" placeholder="Ej.: Recibir el presupuesto"></div>
      <div class="rejilla-campos" style="margin-top:12px"><div class="campo"><label for="u-estado">Estado</label><select id="u-estado">${op(ESTADOS, n.estado)}</select></div>
      <div class="campo"><label for="u-fecha">Fecha</label><input id="u-fecha" type="date" value="${n.fecha || ""}"></div>
      <div class="campo"><label for="u-con">Contacto</label><select id="u-con"><option value="">—</option>${cs.map(c => `<option value="${c.id}" ${c.id === n.contacto_id ? "selected" : ""}>${esc(c.nombre)}</option>`).join("")}</select></div></div>
      <div class="campo" style="margin-top:12px"><label for="u-notas">Notas</label><textarea id="u-notas" rows="2">${esc(n.notas || "")}</textarea></div>`, async () => {
      if (esLector()) return "Modo solo lectura: no se puede guardar.";
      const asunto = $("#u-asunto").value.trim(), estado = $("#u-estado").value; if (!asunto) return "Escribe el asunto.";
      const fila = {asunto, estado, fecha: $("#u-fecha").value || null, contacto_id: +$("#u-con").value || null, notas: $("#u-notas").value.trim() || null, hecho: estado === "Hecho" ? (a && a.hecho) || new Date().toISOString() : null, actualizado: new Date().toISOString()};
      const {error: e} = a ? await sb.from("crm_proveedores_asuntos").update(fila).eq("id", a.id) : await sb.from("crm_proveedores_asuntos").insert({...fila, proveedor_id: n.proveedor_id});
      if (e) return "No se pudo guardar: " + e.message;
      await cargar(); aviso("Guardado");
    }, a ? "Guardar" : "Crear");
  }
  window.enlazarProveedores = function (m) {
    const tecla = (b, f) => { b.onclick = f; b.onkeydown = (e) => { if (e.key === "Enter") f(); }; };
    m.querySelectorAll("[data-prov-nuevo]").forEach(b => b.onclick = () => abrirProv(null));
    m.querySelectorAll("[data-prov-editar]").forEach(b => b.onclick = () => abrirProv(provs.find(p => p.id === +b.dataset.provEditar)));
    m.querySelectorAll("[data-prov-docs]").forEach(b => b.onclick = () => { const p = provs.find(x => x.id === +b.dataset.provDocs);
      modal(`<h3 style="margin-top:0">${esc(p.nombre)}</h3>${bloqueDocsGestion()}`, async () => {}, "Cerrar"); $("#capa [data-cerrar]").style.display = "none"; enlazarDocsGestion("proveedor_id", p.id); });
    m.querySelectorAll("[data-asu-nuevo]").forEach(b => b.onclick = () => abrirAsunto(null, +b.dataset.asuNuevo));
    m.querySelectorAll("[data-asu]").forEach(b => tecla(b, () => abrirAsunto(asuntos.find(a => a.id === +b.dataset.asu))));
    m.querySelectorAll("[data-asu-hecho]").forEach(b => b.onchange = async () => {
      const estado = b.checked ? "Hecho" : "Por hacer"; b.disabled = true;
      const {error: e} = await sb.from("crm_proveedores_asuntos").update({estado, hecho: b.checked ? new Date().toISOString() : null, actualizado: new Date().toISOString()}).eq("id", +b.dataset.asuHecho);
      if (e) fallo(e, "No se pudo cambiar"); else aviso(b.checked ? "Hecho" : "Vuelve a estar por hacer");
      await cargar();
    });
    const ar = m.querySelector("[data-prov-arch]"); if (ar) ar.onclick = () => { verArch = !verArch; render(); };
    const he = m.querySelector("[data-prov-hechos]"); if (he) he.onclick = () => { verHechos = !verHechos; render(); };
    const bu = m.querySelector("#prov-buscar"); if (bu) bu.oninput = () => { buscar = bu.value; const pos = bu.selectionStart; render(); const n = document.getElementById("prov-buscar"); if (n) { n.focus(); n.setSelectionRange(pos, pos); } };
  };
})();
