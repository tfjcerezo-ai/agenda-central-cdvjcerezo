/* Relaciones (doc 41): contactos que no son ventas — proveedores, fabricantes, socios, colaboradores, organismos.
   Tablero por estado, próximo paso con fecha e historial. Separado del Pipeline: no cuenta en conversión ni previsión.
   Solo director (y lector, en solo lectura). Tablas: crm_relaciones y crm_relaciones_act. */
(function () {
  "use strict";
  const ESTADOS = ["Pendiente", "Llamar a", "En curso", "Esperando respuesta", "Esperando documentación", "En revisión", "Finalizada", "Descartada"];
  const TIPOS = ["Fabricante", "Proveedor", "Distribuidor", "Equipo comercial", "Negociación", "Socio", "Colaborador", "Organismo / institución", "Cliente", "Otro"];
  // En la demo no aparecen las empresas de Javier: una sola empresa ficticia y sin filtro de empresa
  const DEMO = !!window.CDV_DEMO, EMPRESAS = DEMO ? ["Empresa Demo"] : ["CDV by JCerezo", "INDUVEC"];
  let rels = null, act = [], cargando = false, filtroEmp = "todas", buscar = "";

  async function cargar() {
    if (cargando) return; cargando = true;
    try {
      const [a, b] = await Promise.all([sb.from("crm_relaciones").select("*").order("nombre"), sb.from("crm_relaciones_act").select("*").order("fecha", {ascending: false})]);
      if (a.error) throw a.error;
      rels = a.data || []; act = b.data || [];
    } catch (e) { rels = []; fallo(e, "No se pudieron cargar las relaciones"); }
    cargando = false;
    if (vista === "relaciones") render();
  }
  window.relacionesPendientes = () => (rels || []).filter(r => !["Finalizada", "Descartada"].includes(r.estado) && r.proximo_paso_fecha && difDias(r.proximo_paso_fecha) <= 0).length;

  const tarjeta = (r) => `<div class="lead" role="button" tabindex="0" data-rel="${r.id}" style="border-left:3px solid ${r.empresa === "INDUVEC" ? "#1aa3b8" : "var(--oro)"}">
    <span class="lead-sup"><span class="avatar">${iniciales(r.nombre)}</span><span class="lead-nom"><b>${esc(r.nombre)}</b><small>${esc(r.persona || "Sin persona de contacto")}</small></span></span>
    <span class="lead-serv"><span class="pildora p-neutro">${esc(r.tipo)}</span> <span class="pildora p-neutro">${esc(r.empresa)}</span>${r.proyecto_id ? ` <span>${etiquetaProy(r.proyecto_id)}</span>` : ""}</span>
    <span class="lead-inf"><span class="paso ${estadoPaso(r.proximo_paso_fecha)}">${esc(r.proximo_paso || "Sin próximo paso")}${r.proximo_paso_fecha ? " · " + rel(r.proximo_paso_fecha) : ""}</span></span>
  </div>`;
  
  window.vRelaciones = function () {
    if (rels === null) { cargar(); return `<div class="cabecera"><div><h2>Gestiones</h2><div class="sub">Cargando…</div></div></div>`; }
    const q = buscar.toLowerCase();
    const ls = rels.filter(r => (filtroEmp === "todas" || r.empresa === filtroEmp) && (!q || (r.nombre + " " + (r.persona || "") + " " + r.tipo).toLowerCase().includes(q)));
    const hoyN = ls.filter(r => !["Finalizada", "Descartada"].includes(r.estado) && r.proximo_paso_fecha && difDias(r.proximo_paso_fecha) <= 0).length;
    return `<div class="cabecera"><div><h2>Gestiones</h2><div class="sub">Equipo comercial, socios, colaboradores y negociaciones · los fabricantes y proveedores van en Proveedores, y los posibles clientes, en el Pipeline${hoyN ? ` · <b style="color:var(--aviso)">${hoyN} para hoy o atrasadas</b>` : ""}</div></div>
      <div class="filtros">${DEMO ? "" : ["todas", ...EMPRESAS].map(e => `<button class="chip" data-rel-emp="${e}" aria-pressed="${filtroEmp === e}">${e === "todas" ? "Todas" : esc(e)}</button>`).join("")}
      <input class="entrada buscar" id="rel-buscar" type="search" placeholder="Buscar" value="${esc(buscar)}" style="max-width:200px">
      ${esLector() ? "" : `<button class="btn btn-oro" data-rel-nueva>+ Nueva gestión</button>`}</div></div>
      <div class="kanban-scroll"><div class="kanban">${ESTADOS.map(e => { const g = ls.filter(r => r.estado === e).sort((a, b) => (a.proximo_paso_fecha || "9").localeCompare(b.proximo_paso_fecha || "9"));
        return `<section class="columna ${["Finalizada", "Descartada"].includes(e) ? "cerrada" : ""}" data-rel-estado="${e}"><div class="col-cab"><div class="col-tit"><h3>${e}</h3><span class="cnt">${g.length}</span></div></div><div class="tarjetas">${g.length ? g.map(tarjeta).join("") : `<div class="vacia">—</div>`}</div></section>`; }).join("")}</div></div>`;
  };

  function formulario(r) {
    r = r || {empresa: EMPRESAS[0], tipo: "Colaborador", estado: "Pendiente"};
    const op = (arr, v) => arr.map(x => `<option ${x === v ? "selected" : ""}>${esc(x)}</option>`).join("");
    const his = r.id ? act.filter(a => a.relacion_id === r.id) : [];
    return `<h3 style="margin-top:0">${r.id ? esc(r.nombre) : "Nueva gestión"}</h3>
      <div class="rejilla-2" style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <div class="campo"><label for="r-nombre">Nombre / entidad</label><input id="r-nombre" required value="${esc(r.nombre || "")}"></div>
        <div class="campo"><label for="r-tipo">Tipo</label><select id="r-tipo">${op(TIPOS, r.tipo)}</select></div>
        <div class="campo"${DEMO ? " hidden" : ""}><label for="r-empresa">Empresa</label><select id="r-empresa">${op(EMPRESAS, r.empresa)}</select></div>
        <div class="campo"><label for="r-estado">Estado</label><select id="r-estado">${op(ESTADOS, r.estado)}</select></div>
        <div class="campo"><label for="r-persona">Persona de contacto</label><input id="r-persona" value="${esc(r.persona || "")}"></div>
        <div class="campo"><label for="r-cargo">Cargo</label><input id="r-cargo" value="${esc(r.cargo || "")}"></div>
        <div class="campo"><label for="r-email">Correo</label><input id="r-email" type="email" value="${esc(r.email || "")}"></div>
        <div class="campo"><label for="r-tel">Teléfono</label><input id="r-tel" value="${esc(r.telefono || "")}"></div>
        <div class="campo"><label for="r-web">Web</label><input id="r-web" value="${esc(r.web || "")}"></div>
        <div class="campo"><label for="r-ubi">País / ciudad</label><input id="r-ubi" value="${esc(r.ubicacion || "")}"></div>
        <div class="campo"><label for="r-proy">Proyecto relacionado</label><select id="r-proy"><option value="">—</option>${proyectos.map(p => `<option value="${p.id}" ${p.id === r.proyecto_id ? "selected" : ""}>${esc((p.cuenta && p.cuenta !== p.nombre ? p.cuenta + " · " : "") + p.nombre)}</option>`).join("")}</select></div>
        <div class="campo"><label for="r-paso">Próximo paso</label><input id="r-paso" value="${esc(r.proximo_paso || "")}" placeholder="Ej.: Insistir por correo"></div>
        <div class="campo"><label for="r-fecha">Fecha del próximo paso</label><input id="r-fecha" type="date" value="${r.proximo_paso_fecha || ""}"></div>
      </div>
      <div class="campo"><label for="r-desc">Descripción</label><textarea id="r-desc" rows="2">${esc(r.descripcion || "")}</textarea></div>
      ${r.id ? `<div class="campo"><label for="r-nota">Añadir al historial (gestión, correo, llamada…)</label><input id="r-nota" placeholder="Ej.: Enviado catálogo por correo"></div>
      <div class="etiq" style="margin:8px 0 4px">Historial</div><ul class="lista" style="max-height:180px;overflow:auto">${his.map(a => `<li><small style="color:var(--texto3)">${fF(a.fecha)}</small> ${esc(a.texto)}</li>`).join("") || "<li>Sin movimientos.</li>"}</ul>${window.bloqueDocsGestion ? bloqueDocsGestion() : ""}` : ""}`;
  }

  async function guardar(r) {
    if (esLector()) return "Modo solo lectura: no se puede guardar.";
    const nombre = $("#r-nombre").value.trim(); if (!nombre) return "Pon el nombre de la entidad.";
    const paso = $("#r-paso").value.trim(), fecha = $("#r-fecha").value, estado = $("#r-estado").value;
    if (paso && !fecha) return "Pon fecha al próximo paso.";
    const fila = {nombre, tipo: $("#r-tipo").value, empresa: $("#r-empresa").value, estado, persona: $("#r-persona").value.trim() || null, cargo: $("#r-cargo").value.trim() || null,
      email: $("#r-email").value.trim() || null, telefono: $("#r-tel").value.trim() || null, web: $("#r-web").value.trim() || null, ubicacion: $("#r-ubi").value.trim() || null,
      proyecto_id: $("#r-proy").value || null, proximo_paso: paso || null, proximo_paso_fecha: paso ? fecha : null, descripcion: $("#r-desc").value.trim() || null, actualizado: new Date().toISOString()};
    const notas = [];
    let id = r && r.id;
    if (id) {
      const {error} = await sb.from("crm_relaciones").update(fila).eq("id", id); if (error) return "No se pudo guardar: " + error.message;
      if (r.estado !== estado) notas.push("Estado: " + r.estado + " → " + estado);
      if ((r.proximo_paso || "") !== (paso || "") || (r.proximo_paso_fecha || "") !== (paso ? fecha : "")) if (paso) notas.push("Próximo paso: " + paso + " · " + fF(fecha));
      const n = $("#r-nota") && $("#r-nota").value.trim(); if (n) notas.push(n);
    } else {
      fila.responsable = yo.id;
      const {data, error} = await sb.from("crm_relaciones").insert(fila).select().single(); if (error) return "No se pudo crear: " + error.message;
      id = data.id; notas.push("Gestión creada");
    }
    if (notas.length) await sb.from("crm_relaciones_act").insert(notas.map(texto => ({relacion_id: id, autor_id: yo.id, tipo: "nota", texto})));
    rels = null; aviso("Guardado");
  }

  // Mover una relación de estado arrastrándola (ratón, o dedo manteniendo pulsado medio segundo)
  async function mover(id, estado) {
    if (esLector()) return aviso("Modo solo lectura", true);
    const r = rels.find(x => x.id === id); if (!r || r.estado === estado) return;
    const antes = r.estado; r.estado = estado; render();
    const {error} = await sb.from("crm_relaciones").update({estado, actualizado: new Date().toISOString()}).eq("id", id);
    if (error) { r.estado = antes; render(); return fallo(error, "No se pudo mover"); }
    await sb.from("crm_relaciones_act").insert({relacion_id: id, autor_id: yo.id, tipo: "nota", texto: "Estado: " + antes + " → " + estado});
    act.unshift({relacion_id: id, texto: "Estado: " + antes + " → " + estado, fecha: new Date().toISOString()});
    aviso(r.nombre + " → " + estado);
  }
  function arrastre(m) {
    const cols = [...m.querySelectorAll("[data-rel-estado]")];
    const marca = (c) => cols.forEach(x => x.style.outline = x === c ? "2px dashed var(--oro)" : "");
    m.querySelectorAll("[data-rel]").forEach(t => {
      t.draggable = true; t.style.cursor = "grab";
      t.ondragstart = (e) => { e.dataTransfer.setData("text/plain", t.dataset.rel); t.style.opacity = ".45"; };
      t.ondragend = () => { t.style.opacity = ""; marca(null); };
      // Táctil
      let timer = null, activo = false, fant = null, sobre = null, x0 = 0, y0 = 0;
      t.addEventListener("touchstart", (e) => { if (e.touches.length !== 1) return; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
        timer = setTimeout(() => { timer = null; activo = true; t.style.opacity = ".45"; if (navigator.vibrate) navigator.vibrate(30);
          const rc = t.getBoundingClientRect(); fant = t.cloneNode(true); Object.assign(fant.style, {position: "fixed", left: rc.left + "px", top: rc.top + "px", width: rc.width + "px", zIndex: 9999, pointerEvents: "none", opacity: ".92"});
          fant._dx = x0 - rc.left; fant._dy = y0 - rc.top; document.body.appendChild(fant); }, 450); }, {passive: true});
      t.addEventListener("touchmove", (e) => { const p = e.touches[0];
        if (!activo) { if (timer && (Math.abs(p.clientX - x0) > 10 || Math.abs(p.clientY - y0) > 10)) { clearTimeout(timer); timer = null; } return; }
        e.preventDefault(); fant.style.left = (p.clientX - fant._dx) + "px"; fant.style.top = (p.clientY - fant._dy) + "px";
        const b = document.elementFromPoint(p.clientX, p.clientY); sobre = b && b.closest("[data-rel-estado]"); marca(sobre); }, {passive: false});
      const fin = (e) => { clearTimeout(timer); timer = null; if (!activo) return; e.preventDefault(); activo = false; if (fant) fant.remove(); fant = null; t.style.opacity = ""; marca(null);
        t._ignorar = true; setTimeout(() => t._ignorar = false, 400); if (sobre) mover(+t.dataset.rel, sobre.dataset.relEstado); sobre = null; };
      t.addEventListener("touchend", fin); t.addEventListener("touchcancel", fin);
    });
    cols.forEach(c => {
      c.ondragover = (e) => { e.preventDefault(); marca(c); };
      c.ondragleave = (e) => { if (!c.contains(e.relatedTarget)) c.style.outline = ""; };
      c.ondrop = (e) => { e.preventDefault(); marca(null); const id = +e.dataTransfer.getData("text/plain"); if (id) mover(id, c.dataset.relEstado); };
    });
  }

  window.enlazarRelaciones = function (m) {
    arrastre(m);
    m.querySelectorAll("[data-rel]").forEach(b => { const abrir = () => { if (b._ignorar) return; const r = rels.find(x => x.id === +b.dataset.rel); modal(formulario(r), () => guardar(r), "Guardar");
      if (window.enlazarDocsGestion) enlazarDocsGestion("relacion_id", r.id, async (n, nota) => { const texto = "📄 Documento subido: " + n + (nota ? " · " + nota : ""); await sb.from("crm_relaciones_act").insert({relacion_id: r.id, autor_id: yo.id, tipo: "nota", texto}); act.unshift({relacion_id: r.id, texto, fecha: new Date().toISOString()}); }); }; b.onclick = abrir; b.onkeydown = (e) => { if (e.key === "Enter") abrir(); }; });
    m.querySelectorAll("[data-rel-nueva]").forEach(b => b.onclick = () => modal(formulario(null), () => guardar(null), "Crear"));
    m.querySelectorAll("[data-rel-emp]").forEach(b => b.onclick = () => { filtroEmp = b.dataset.relEmp; render(); });
    const bu = m.querySelector("#rel-buscar"); if (bu) bu.oninput = () => { buscar = bu.value; const pos = bu.selectionStart; render(); const n = document.getElementById("rel-buscar"); if (n) { n.focus(); n.setSelectionRange(pos, pos); } };
  };
  window.cargarRelaciones = cargar;
})();
