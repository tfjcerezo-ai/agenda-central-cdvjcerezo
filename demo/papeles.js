/* «Subir papeles» en Gastos (doc sistemas/45) · SOLO DEMO
   - Subir fotos o PDF de facturas y tiques, varios a la vez.
   - En la demo, los 3 papeles de ejemplo se «leen» solos (lectura simulada: no sale nada a ningún servicio).
     Los archivos propios quedan en «Por revisar» para rellenarlos a mano.
   - Nada cuenta en los gastos hasta que se aprueba. Aviso de posibles duplicados. El papel queda guardado con el gasto.
   - Importar gastos antiguos desde Excel (también pasan por «Por revisar»).
   Lo carga solo la copia de la demo (scripts/build-demo-crm.mjs). Usa las funciones globales del CRM (sb, gastos, modal, aviso, esc, eur…). */
(function () {
  "use strict";
  if (!window.CDV_DEMO) return;
  const SS = window.sessionStorage, KEY = "demo:papeles";
  let lista = []; try { lista = JSON.parse(SS.getItem(KEY) || "[]"); } catch (e) { lista = []; }
  const memoria = {}; // archivos grandes: solo mientras la pestaña siga abierta
  const guarda = () => { try { SS.setItem(KEY, JSON.stringify(lista)); } catch (e) { lista.forEach(p => { if (p.url && p.url.length > 200000) { memoria[p.id] = p.url; p.url = null; p.enMemoria = true; } }); try { SS.setItem(KEY, JSON.stringify(lista)); } catch (e2) {} } };
  const nid = () => Math.max(0, ...lista.map(p => p.id)) + 1;
  const hoyMenos = (n) => { const x = new Date(); x.setDate(x.getDate() - n); return fechaISO(x); };
  const clave = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  const norm = (t) => clave(String(t || "").toLowerCase().replace(/\(ejemplo\)/g, "").replace(/[\s,]+(s\.?\s?l\.?u?|s\.?\s?a)\.?\s*$/, ""));
  const urlDe = (p) => p.url || memoria[p.id] || null;

  /* ---------- Papeles de ejemplo (ficticios) ---------- */
  function svgFactura(o) {
    const lin = (y, t, x = 40, tam = 15, peso = 400, col = "#222") => `<text x="${x}" y="${y}" font-family="Arial" font-size="${tam}" font-weight="${peso}" fill="${col}">${t}</text>`;
    const s = `<svg xmlns="http://www.w3.org/2000/svg" width="595" height="760" viewBox="0 0 595 760"><rect width="595" height="760" fill="#fff"/><rect x="0" y="0" width="595" height="8" fill="${o.color}"/>
      ${lin(60, o.proveedor, 40, 22, 700, o.color)}${lin(84, "NIF " + o.nif + " · " + o.dir, 40, 12, 400, "#666")}
      ${lin(140, o.titulo, 40, 18, 700)}${lin(166, "Nº " + o.numero, 40, 14)}${lin(188, "Fecha: " + o.fechaTxt, 40, 14)}
      ${lin(230, "Cliente: Empresa Demo S.L.", 40, 13, 400, "#444")}
      <line x1="40" y1="270" x2="555" y2="270" stroke="#ccc"/>${lin(296, "Concepto", 40, 13, 700)}${lin(296, "Importe", 470, 13, 700)}
      ${lin(326, o.concepto, 40, 14)}${lin(326, o.base.toFixed(2).replace(".", ",") + " €", 470, 14)}
      <line x1="40" y1="560" x2="555" y2="560" stroke="#ccc"/>
      ${lin(590, "Base imponible", 330, 14)}${lin(590, o.base.toFixed(2).replace(".", ",") + " €", 470, 14)}
      ${lin(614, "IVA " + o.iva + " %", 330, 14)}${lin(614, (o.base * o.iva / 100).toFixed(2).replace(".", ",") + " €", 470, 14)}
      ${lin(646, "TOTAL", 330, 17, 700)}${lin(646, (o.base * (1 + o.iva / 100)).toFixed(2).replace(".", ",") + " €", 470, 17, 700)}
      ${lin(730, "DOCUMENTO DE EJEMPLO · DEMO · SIN VALIDEZ", 150, 12, 700, "#C0392B")}</svg>`;
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s);
  }
  function ejemplos() {
    const fDMA = (iso) => iso.split("-").reverse().join("/");
    const base = [
      {proveedor: "Papelería Ríos (ejemplo)", nif: "B00000018", dir: "C/ Mayor 1, Madrid", titulo: "FACTURA", numero: "PR-2026-0412", fecha: hoyMenos(6), concepto: "Material de oficina", categoria: "Material y equipos", base: 64.5, iva: 21, color: "#2E6DA4"},
      {proveedor: "Telefonía Nube (ejemplo)", nif: "A00000026", dir: "Av. de Europa 10, Madrid", titulo: "FACTURA", numero: "TN-88310", fecha: hoyMenos(3), concepto: "Línea móvil y fibra · mes en curso", categoria: "Telefonía e internet", base: 52.07, iva: 21, color: "#7A4FB3"},
      {proveedor: "Software de gestión (ejemplo)", nif: "B00000034", dir: "C/ Industria 5, Valencia", titulo: "FACTURA", numero: "SW-118", fecha: hoyMenos(18), concepto: "Licencias del mes", categoria: "Software y suscripciones", base: 89, iva: 21, color: "#1E8A5A"},
    ];
    return base.map(o => ({nombre: "factura-" + o.numero.toLowerCase() + ".svg", tipo: "image/svg+xml", url: svgFactura({...o, fechaTxt: fDMA(o.fecha)}), origen: "ejemplo",
      datos: {proveedor: o.proveedor, fecha: o.fecha, numero: o.numero, nif_proveedor: o.nif, concepto: o.concepto, categoria: o.categoria, base: o.base, iva_pct: o.iva}}));
  }

  /* ---------- Duplicados: mismo proveedor (o NIF) y mismo número, o mismo proveedor, fecha e importe ---------- */
  function duplicado(p) {
    const d = p.datos || {}; if (!d.proveedor && !d.nif_proveedor) return null;
    const mismoProv = (x) => (d.nif_proveedor && x.nif_proveedor && norm(d.nif_proveedor) === norm(x.nif_proveedor)) || (d.proveedor && norm(d.proveedor) === norm(x.proveedor));
    const g = gastos.find(x => x.estado !== "descartado" && mismoProv(x) && ((d.numero && x.numero && norm(d.numero) === norm(x.numero)) || (d.fecha === x.fecha && +d.base === +x.base)));
    if (g) return "Ya hay un gasto igual: " + g.proveedor + (g.numero ? " · Nº " + g.numero : "") + " · " + fF(g.fecha);
    const o = lista.find(x => x.id !== p.id && x.datos && mismoProv(x.datos) && d.numero && norm(d.numero) === norm(x.datos.numero));
    return o ? "Este papel está repetido en «Por revisar»" : null;
  }
  const totalDe = (d) => d && d.base != null && d.base !== "" ? r2(+d.base * (1 + (+d.iva_pct || 0) / 100)) : null;

  /* ---------- Vista ---------- */
  const boton = () => `<button class="btn" id="subir-papeles" title="Sube fotos o PDF de tus facturas y tiques">📎 Subir papeles</button>`;
  function bloque() {
    if (!lista.length) return "";
    const listos = lista.filter(p => p.leido && !duplicado(p) && p.datos && p.datos.proveedor && p.datos.fecha && p.datos.base != null);
    return `<div class="bloque" style="margin-bottom:16px;border-color:rgba(201,162,39,.45)"><div class="bloque-cab"><h3>Por revisar <span style="color:var(--texto3);font-weight:400">${lista.length}</span></h3>
      <span style="display:flex;gap:8px;flex-wrap:wrap">${listos.length ? `<button class="btn btn-oro" id="pap-aprobar-todos">✓ Aprobar ${listos.length} sin dudas</button>` : ""}</span></div>
      <p style="font-size:12.5px;color:var(--texto3);margin:0 0 10px">Estos papeles <b>aún no cuentan</b> en los gastos ni en los impuestos. Revisa los datos y apruébalos.</p>
      <div class="tabla-env"><table><thead><tr><th>Papel</th><th>Proveedor</th><th>Fecha</th><th>Categoría</th><th class="num">Base</th><th class="num">Total</th><th></th></tr></thead><tbody>
      ${lista.map(p => { const d = p.datos || {}, dup = duplicado(p);
        return `<tr><td><button class="btn-texto" type="button" data-pap-ver="${p.id}" title="Ver el papel">📎 ${esc(p.nombre.length > 26 ? p.nombre.slice(0, 24) + "…" : p.nombre)}</button>
          <small style="display:block;color:var(--texto3)">${p.origen === "excel" ? "de Excel" : p.leido ? "leído automáticamente" : "por rellenar"}</small></td>
          <td>${d.proveedor ? esc(d.proveedor) : `<span style="color:var(--texto3)">—</span>`}${d.numero ? `<small style="display:block;color:var(--texto3)">Nº ${esc(d.numero)}</small>` : ""}${dup ? `<small style="display:block;color:#E0A030">⚠ ${esc(dup)}</small>` : ""}</td>
          <td>${d.fecha ? fF(d.fecha) : "—"}</td><td>${esc(d.categoria || "—")}</td><td class="num">${d.base != null && d.base !== "" ? eur(+d.base) : "—"}</td><td class="num">${totalDe(d) != null ? eur(totalDe(d)) : "—"}</td>
          <td style="white-space:nowrap"><button class="btn" type="button" data-pap-rev="${p.id}">Revisar</button> <button class="btn-texto" type="button" data-pap-quitar="${p.id}" title="Quitar sin apuntar">✕</button></td></tr>`; }).join("")}
      </tbody></table></div></div>`;
  }
  const clip = (g) => g.papel ? ` <button class="btn-texto" type="button" data-papel-gasto="${g.id}" title="Ver el papel de este gasto" style="padding:0 2px">📎</button>` : "";

  function verPapel(nombre, url) {
    const capa = document.createElement("div");
    capa.style.cssText = "position:fixed;inset:0;z-index:120;background:rgba(0,0,0,.75);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:20px";
    const pdf = url && /^data:application\/pdf|^blob:/.test(url) && /\.pdf$/i.test(nombre);
    capa.innerHTML = `<div style="color:#fff;font-size:13px">${esc(nombre)} · <button type="button" class="btn" id="pap-cerrar">Cerrar</button></div>` +
      (!url ? `<div style="color:#fff;max-width:420px;text-align:center">El archivo ya no está en esta pestaña (en la demo los archivos grandes solo se guardan mientras la pestaña sigue abierta).</div>`
        : pdf ? `<iframe src="${url}" style="width:min(820px,96vw);height:80vh;border:0;background:#fff"></iframe>` : `<img src="${url}" alt="${esc(nombre)}" style="max-width:min(820px,96vw);max-height:82vh;background:#fff;box-shadow:0 6px 30px rgba(0,0,0,.5)">`);
    document.body.appendChild(capa);
    const cerrar = () => capa.remove(); capa.querySelector("#pap-cerrar").onclick = cerrar; capa.onclick = (e) => { if (e.target === capa) cerrar(); };
  }

  /* ---------- Subir ---------- */
  const leerArchivo = (f) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ok(null); r.readAsDataURL(f); });
  function subir() {
    modal(`<h3>📎 Subir papeles</h3>
      <p style="font-size:13px;margin:0">Sube fotos o PDF de tus facturas y tiques, <b>varios a la vez</b>. Se leen solos (proveedor, fecha, número, NIF, base, IVA y categoría) y quedan en <b>«Por revisar»</b>: no cuentan hasta que los apruebes.</p>
      <div class="campo"><label for="pap-arch">Fotos o PDF</label><input id="pap-arch" type="file" multiple accept="image/*,application/pdf"></div>
      <p class="nota-ejemplo" style="text-align:left;margin:0">En esta demo la lectura automática funciona con los <b>papeles de ejemplo</b>. Tus propios archivos quedan en «Por revisar» para rellenar los datos a mano. Con el ERP contratado, la lectura automática funciona también con tus papeles reales, sin que salgan de Europa. No subas papeles reales: es una demo y no se guarda nada al cerrar.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" id="pap-ejemplo">🧾 Probar con 3 papeles de ejemplo</button><button type="button" class="btn" id="pap-excel-btn">⬆ Importar gastos antiguos (Excel)</button><button type="button" class="btn-texto" id="pap-plantilla">Descargar plantilla Excel</button></div>
      <input id="pap-excel" type="file" accept=".xlsx,.xls,.csv" hidden>`, async () => {
      const fs = [...($("#pap-arch").files || [])];
      if (!fs.length) return "Elige al menos un archivo, o prueba con los papeles de ejemplo.";
      for (const f of fs) {
        const id = nid(), url = await leerArchivo(f);
        lista.push({id, nombre: f.name, tipo: f.type, url, origen: "subido", leido: false, datos: {fecha: fechaISO(new Date()), categoria: "Otros", iva_pct: 21}});
      }
      guarda(); aviso(fs.length + (fs.length === 1 ? " papel subido" : " papeles subidos") + ". Revísalos en «Por revisar».");
    }, "Subir");
    $("#pap-ejemplo").onclick = async (e) => {
      const b = e.target; b.disabled = true; b.textContent = "Leyendo los papeles…";
      await new Promise(r => setTimeout(r, 1400));
      ejemplos().forEach(p => lista.push({...p, id: nid(), leido: true}));
      guarda(); cerrarCapa(); render(); aviso("3 papeles leídos. Revisa los datos y apruébalos.");
    };
    $("#pap-excel-btn").onclick = () => $("#pap-excel").click();
    $("#pap-excel").onchange = (e) => importarExcel(e.target.files[0]);
    $("#pap-plantilla").onclick = plantilla;
  }

  /* ---------- Excel de gastos antiguos ---------- */
  async function cargaXLSX() { if (!window.XLSX) await new Promise((ok, ko) => { const sc = document.createElement("script"); sc.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"; sc.onload = ok; sc.onerror = () => ko(new Error("no se pudo cargar el lector de Excel")); document.head.appendChild(sc); }); }
  const COLS = {fecha: ["fecha"], proveedor: ["proveedor", "emisor"], nif_proveedor: ["nif", "cif", "nif proveedor"], numero: ["numero", "nº", "n factura", "factura"], concepto: ["concepto", "descripcion"], categoria: ["categoria"], base: ["base", "base imponible", "importe sin iva"], iva_pct: ["iva", "% iva", "iva %"]};
  function fechaDe(v) {
    if (v == null || v === "") return null;
    if (typeof v === "number") { const x = new Date(Math.round((v - 25569) * 86400000)); return fechaISO(x); }
    const s = String(v).trim(), m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
    if (m) return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
  }
  const num = (v) => v == null || v === "" ? null : typeof v === "number" ? v : +String(v).replace(/[€%\s]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  async function importarExcel(f) {
    if (!f) return;
    try {
      await cargaXLSX();
      const wb = XLSX.read(await f.arrayBuffer(), {type: "array"}), filas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {defval: ""});
      if (!filas.length) return aviso("El Excel no tiene filas", true);
      const claves = Object.keys(filas[0]), mapa = {};
      Object.entries(COLS).forEach(([k, alias]) => { const c = claves.find(x => alias.some(a => clave(x) === clave(a))); if (c) mapa[k] = c; });
      if (!mapa.proveedor || !mapa.base) return aviso("No encuentro las columnas «Proveedor» y «Base». Usa la plantilla.", true);
      let n = 0;
      filas.forEach(r => {
        const d = {proveedor: String(r[mapa.proveedor] || "").trim(), base: num(r[mapa.base])};
        if (!d.proveedor || d.base == null || isNaN(d.base)) return;
        d.fecha = mapa.fecha ? fechaDe(r[mapa.fecha]) : null; d.numero = mapa.numero ? String(r[mapa.numero] || "").trim() || null : null;
        d.nif_proveedor = mapa.nif_proveedor ? String(r[mapa.nif_proveedor] || "").trim() || null : null; d.concepto = mapa.concepto ? String(r[mapa.concepto] || "").trim() || null : null;
        const cat = mapa.categoria ? String(r[mapa.categoria] || "").trim() : ""; d.categoria = CATEGORIAS_GASTO.find(c => clave(c) === clave(cat)) || "Otros";
        const iva = mapa.iva_pct ? num(r[mapa.iva_pct]) : 21; d.iva_pct = iva == null || isNaN(iva) ? 21 : iva < 1 && iva > 0 ? iva * 100 : iva;
        lista.push({id: nid(), nombre: f.name + " · fila " + (filas.indexOf(r) + 2), tipo: "excel", url: null, origen: "excel", leido: true, datos: d}); n++;
      });
      guarda(); cerrarCapa(); render(); aviso(n ? n + " gastos importados a «Por revisar»." : "No había filas con proveedor y base.", !n);
    } catch (e) { aviso("No se pudo leer el Excel: " + e.message, true); }
  }
  async function plantilla() {
    try { await cargaXLSX(); } catch (e) { return aviso(e.message, true); }
    const ws = XLSX.utils.json_to_sheet([{Fecha: "15/01/2026", Proveedor: "Proveedor de ejemplo", NIF: "B00000000", "Nº factura": "F-001", Concepto: "Descripción", Categoría: "Otros", Base: 100, "IVA %": 21}]);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Gastos"); XLSX.writeFile(wb, "plantilla-gastos.xlsx");
  }

  /* ---------- Revisar y aprobar ---------- */
  const filaGasto = (p) => { const d = p.datos; return {fecha: d.fecha, proveedor: d.proveedor, nif_proveedor: d.nif_proveedor || null, numero: d.numero || null, concepto: d.concepto || null, categoria: d.categoria || "Otros", proyecto_id: d.proyecto_id || null,
    base: r2(+d.base), iva_pct: +d.iva_pct || 0, irpf_pct: 0, deducible_pct: 100, gasto_pct: 100, estado: "pagado", papel: p.url || memoria[p.id] ? {nombre: p.nombre, tipo: p.tipo, url: p.url || null} : null}; };
  async function aprobar(p) {
    const {data, error} = await sb.from("gastos").insert(filaGasto(p)).select().single();
    if (error) { aviso("No se pudo apuntar: " + error.message, true); return false; }
    if (!data.papel && memoria[p.id]) memoria["g" + data.id] = memoria[p.id];
    gastos.push(data); gastos.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    lista = lista.filter(x => x.id !== p.id); guarda(); return true;
  }
  function revisar(id) {
    const p = lista.find(x => x.id === id); if (!p) return; const d = p.datos = p.datos || {}, dup = duplicado(p), url = urlDe(p);
    modal(`<h3>Revisar papel</h3>
      ${url ? `<button type="button" class="btn-texto" id="pr-ver" style="align-self:flex-start">📎 Ver ${esc(p.nombre)}</button>` : `<p class="nota-ejemplo" style="text-align:left;margin:0">${esc(p.nombre)}</p>`}
      ${dup ? `<p class="nota-ejemplo" style="text-align:left;margin:0;color:#E0A030">⚠ ${esc(dup)}. Compruébalo antes de aprobar.</p>` : ""}
      ${p.leido ? `<p class="nota-ejemplo" style="text-align:left;margin:0">Datos leídos del papel. Comprueba que están bien.</p>` : ""}
      <div class="rejilla-campos">
        <div class="campo"><label for="pr-prov">Proveedor *</label><input id="pr-prov" value="${esc(d.proveedor || "")}"></div>
        <div class="campo"><label for="pr-nif">NIF del proveedor</label><input id="pr-nif" value="${esc(d.nif_proveedor || "")}"></div>
        <div class="campo"><label for="pr-fecha">Fecha de la factura *</label><input id="pr-fecha" type="date" value="${esc(d.fecha || "")}"></div>
        <div class="campo"><label for="pr-num">Nº de factura</label><input id="pr-num" value="${esc(d.numero || "")}"></div>
        <div class="campo" style="grid-column:1/-1"><label for="pr-con">Concepto</label><input id="pr-con" value="${esc(d.concepto || "")}"></div>
        <div class="campo"><label for="pr-cat">Categoría</label><select id="pr-cat">${CATEGORIAS_GASTO.map(c => `<option ${(d.categoria || "Otros") === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
        <div class="campo"><label for="pr-dest">Proyecto</label><select id="pr-dest">${opcionesDestino(d.proyecto_id || "")}</select></div>
        <div class="campo"><label for="pr-base">Base (sin IVA) *</label><input id="pr-base" type="number" step="0.01" value="${d.base != null ? esc(d.base) : ""}"></div>
        <div class="campo"><label for="pr-iva">IVA %</label><input id="pr-iva" type="number" step="0.01" value="${d.iva_pct != null ? esc(d.iva_pct) : 21}"></div>
        <p class="nota-ejemplo" id="pr-total" style="grid-column:1/-1"></p>
      </div>`, async () => {
      Object.assign(d, {proveedor: $("#pr-prov").value.trim(), nif_proveedor: $("#pr-nif").value.trim() || null, fecha: $("#pr-fecha").value, numero: $("#pr-num").value.trim() || null, concepto: $("#pr-con").value.trim() || null,
        categoria: $("#pr-cat").value, proyecto_id: $("#pr-dest").value || null, base: parseFloat($("#pr-base").value), iva_pct: +$("#pr-iva").value || 0});
      guarda();
      if (!d.proveedor || !d.fecha || isNaN(d.base)) return "Proveedor, fecha y base son obligatorios.";
      const du = duplicado(p); if (du && !confirm(du + ".\n¿Apuntarlo de todas formas?")) return "No se ha apuntado (posible duplicado).";
      if (await aprobar(p)) aviso("Gasto apuntado con su papel");
    }, "✓ Aprobar y apuntar");
    const t = () => { const b = parseFloat($("#pr-base").value), i = +$("#pr-iva").value || 0; $("#pr-total").textContent = isNaN(b) ? "" : "Total con IVA: " + eur(r2(b * (1 + i / 100))); };
    $("#pr-base").oninput = t; $("#pr-iva").oninput = t; t();
    const v = $("#pr-ver"); if (v) v.onclick = () => verPapel(p.nombre, url);
  }

  function enlazar(r) {
    const b = $("#subir-papeles", r); if (b) b.onclick = subir;
    r.querySelectorAll("[data-pap-rev]").forEach(x => x.onclick = () => revisar(+x.dataset.papRev));
    r.querySelectorAll("[data-pap-ver]").forEach(x => x.onclick = () => { const p = lista.find(y => y.id === +x.dataset.papVer); if (p) p.origen === "excel" ? aviso("Viene de un Excel: no hay papel que ver") : verPapel(p.nombre, urlDe(p)); });
    r.querySelectorAll("[data-pap-quitar]").forEach(x => x.onclick = () => { if (!confirm("¿Quitar este papel sin apuntarlo?")) return; lista = lista.filter(y => y.id !== +x.dataset.papQuitar); guarda(); render(); });
    r.querySelectorAll("[data-papel-gasto]").forEach(x => x.onclick = (e) => { e.stopPropagation(); const g = gastos.find(y => y.id === +x.dataset.papelGasto); if (g && g.papel) verPapel(g.papel.nombre, g.papel.url || memoria["g" + g.id]); });
    const t = $("#pap-aprobar-todos", r);
    if (t) t.onclick = async () => {
      const ok = lista.filter(p => p.leido && !duplicado(p) && p.datos && p.datos.proveedor && p.datos.fecha && p.datos.base != null);
      if (!confirm("¿Apuntar " + ok.length + " gastos? Los que tienen dudas o posibles duplicados se quedan en «Por revisar».")) return;
      let n = 0; for (const p of ok) if (await aprobar(p)) n++;
      render(); aviso(n + " gastos apuntados");
    };
  }

  window.CDV_PAPELES = {boton, bloque, clip, enlazar};
})();
