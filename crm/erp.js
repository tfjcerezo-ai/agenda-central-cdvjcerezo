/* ERP v1 · Emisión de facturas desde el CRM (CDV by JCerezo) · doc sistemas/42
   - «Emitir factura»: líneas a mano o a partir de las ventas; la base de datos pone el número (sin huecos),
     calcula los importes y encadena la factura con la anterior (preparado para VERI*FACTU, apagado).
   - Una factura emitida no se puede modificar ni borrar: solo marcar el cobro, notas, o emitir una rectificativa.
   - La factura se ve e imprime (Guardar como PDF) siempre igual, a partir de los datos guardados.
   Usa las funciones y variables globales del CRM (sb, facturas, ventas, modal, aviso, esc, eur, r2…). */
(function () {
  "use strict";
  let emisor; // fila de erp_emisor (datos fiscales); se carga al usarla
  const cargarEmisor = async () => {
    if (emisor !== undefined) return emisor;
    const {data, error} = await sb.from("erp_emisor").select("*").eq("id", 1).maybeSingle();
    emisor = error ? null : data; return emisor;
  };
  const e2 = (n) => (Number(n) || 0).toLocaleString("de-DE", {minimumFractionDigits: 2, maximumFractionDigits: 2}) + " €";
  const pct = (n) => (Number(n) || 0).toLocaleString("de-DE", {maximumFractionDigits: 2}) + " %";
  const fDMA = (s) => { const [a, m, d] = String(s || "").slice(0, 10).split("-"); return d ? `${d}/${m}/${a}` : ""; };
  const totLinea = (l) => r2((+l.cantidad || 1) * (l.pct === "" || l.pct == null ? +l.base || 0 : (+l.base || 0) * +l.pct / 100));
  const TIPOS = {liquidacion: "Liquidación de comisiones", otra: "Servicios / venta", a_cuenta: "A cuenta"};

  // QR con la librería local (crm/lib/qrcode.js, licencia MIT), nivel de corrección M
  const svgQR = (url) => { try { const q = qrcode(0, "M"); q.addData(url); q.make(); return q.createSvgTag({cellSize: 4, margin: 0, scalable: true}).replace("<svg ", '<svg width="100%" height="100%" '); } catch (e) { return "QR no disponible"; } };
  /* ---------- Factura imprimible (mismo formato que el modelo de Excel de Javier) ---------- */
  function htmlFactura(f, modo) {
    const borrador = modo === true || modo === "borrador", proforma = modo === "proforma";
    const em = f.emisor || emisor || {};
    const ls = f.lineas || [], conPct = ls.some(l => l.tipo !== "titulo" && l.pct != null && l.pct !== "");
    const rect = f.tipo === "rectificativa", orig = rect ? facturas.find(x => +x.id === +f.rectifica_id) : null;
    const base = +f.base || 0, ivaP = +f.iva_pct || 0, irpfP = +f.irpf_pct || 0;
    const iva = r2(base * ivaP / 100), irpf = r2(base * irpfP / 100), total = r2(base + iva - irpf);
    const fila = (l) => l.tipo === "titulo"
      ? `<tr class="tit"><td></td><td colspan="${conPct ? 4 : 3}">${esc(l.descripcion)}</td></tr>`
      : `<tr><td class="c">${esc(String(+l.cantidad || 1).replace(".", ","))}</td><td>${esc(l.descripcion)}</td><td class="n">${e2(l.base)}</td>${conPct ? `<td class="c">${l.pct == null || l.pct === "" ? "" : pct(l.pct)}</td>` : ""}<td class="n">${e2(l.total != null ? l.total : totLinea(l))}</td></tr>`;
    // VERI*FACTU (art. 20 y 21 Orden HAC/1177/2024): QR de 30-40 mm, corrección de errores M, URL de cotejo de la AEAT; y la leyenda si el sistema remite a la AEAT.
    // Solo sale cuando se active en los datos del emisor (qr_activo y qr_url confirmada con el documento técnico de la AEAT).
    const conQR = !borrador && !proforma && em.qr_activo && em.qr_url && f.numero;
    const urlQR = conQR ? `${em.qr_url}${em.qr_url.includes("?") ? "&" : "?"}nif=${encodeURIComponent(String(em.nif || "").trim())}&numserie=${encodeURIComponent(f.numero)}&fecha=${fDMA(f.fecha).replace(/\//g, "-")}&importe=${r2(base + iva).toFixed(2)}` : "";
    // Posición del QR: abajo a la derecha por defecto (junto a los datos de pago); «arriba» si la AEAT lo exigiera
    const bloqueQR = conQR ? `<div style="display:flex;flex-direction:column;align-items:center;gap:4px;margin-top:8px;flex:none;width:44mm"><div id="qr" style="width:35mm;height:35mm">${svgQR(urlQR)}</div>${em.verifactu_activo ? `<div style="text-align:center;font-size:8.5px;font-weight:700;line-height:1.3">Factura verificable en la sede electrónica de la AEAT<br>VERI*FACTU</div>` : ""}</div>` : "";
    const titulo = f.tipo === "liquidacion" ? "LIQUIDACIÓN DE COMISIONES " + String(f.cliente || "").toUpperCase().replace(/\s*S\.?L\.?U?\.?$/, "") : (f.concepto || "DETALLE");
    return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${proforma ? "Factura proforma" : borrador ? "Borrador" : "Factura " + esc(f.numero)} · ${esc(f.cliente)}</title>
<style>
 @page{size:A4;margin:14mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#111;font-size:12px;margin:0}
 .hoja{max-width:182mm;margin:0 auto}.amar{border:1.5px solid #F2C200}.cab{display:grid;grid-template-columns:1fr 1fr;gap:18px;align-items:start}
 .emisor{padding:6px 8px;line-height:1.45}.emisor h1{font-size:15px;margin:0;text-align:center;text-decoration:underline}.emisor .com{text-align:center;font-weight:700;font-style:italic;margin-bottom:4px}
 .logo{justify-self:center;width:110px;height:130px;display:flex;align-items:center;justify-content:center}.logo img{max-width:100%;max-height:100%}
 .bloque2{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:12px}.cliente{padding:6px 8px;line-height:1.5}.cliente b{display:block}
 .num{padding:10px;text-align:center;font-weight:700}.fact{font:900 34px/1 'Arial Black',Arial,sans-serif;color:#E3B100;text-align:center;margin:16px 0;letter-spacing:1px}.fact.r{font-size:22px}
 .pet{margin-top:12px;padding:3px 8px;width:60%}.desc{margin:14px auto 0;width:62%;text-align:center;padding:6px 10px}.desc b{display:block;font-size:14px;margin-bottom:6px}.desc small{font-size:10px}
 table{width:100%;border-collapse:collapse;margin-top:22px;font-size:11px}th,td{border:1px solid #F2C200;padding:4px 6px}thead tr.t th{background:#F2C200;text-align:center;font-weight:700}
 thead tr.h th{background:#fff;font-weight:700}.c{text-align:center}.n{text-align:right;white-space:nowrap}tr.tit td{background:#FFF8DC;font-weight:700;font-size:10px}
 .tot{width:100%;margin-top:0}.tot td{border:1px solid #F2C200}.tot .et{text-align:center}.pagar td{background:#111;color:#fff;font-weight:700;border-top:3px solid #c00}
 .pago{margin-top:18px;line-height:1.5;font-size:11.5px;white-space:nowrap}.pie{margin-top:14px;font-size:9px;color:#666}
 .marca{position:fixed;top:40%;left:0;right:0;text-align:center;font:900 70px Arial;color:rgba(200,0,0,.13);transform:rotate(-25deg)}
 @media print{.marca{position:fixed}}
</style></head><body><div class="hoja">${borrador ? `<div class="marca">BORRADOR</div>` : ""}
 <div class="cab"><div class="emisor amar"><h1>${esc(em.nombre || "")}</h1>${em.nombre_comercial ? `<div class="com">${esc(String(em.nombre_comercial).toUpperCase())}</div>` : ""}
   ${esc(em.direccion || "")}<br>${esc([em.ciudad, em.cp].filter(Boolean).join(", "))}${em.provincia && em.provincia !== em.ciudad ? " " + esc(em.provincia) : ""}<br>${esc(em.telefono || "")}<br>NIF: ${esc(em.nif || "")}</div>
  ${em.logo ? `<div class="logo amar"><img src="${logos[em.logo] || location.origin + esc(em.logo)}" alt=""></div>` : "<div></div>"}</div>
 ${conQR && em.qr_posicion === "arriba" ? bloqueQR : ""}
 <div class="bloque2"><div class="cliente amar"><b>CLIENTE :</b>Nombre: ${esc(f.cliente || "")}<br>Dirección: ${esc(f.cliente_direccion || "")}<br>Ciudad: ${esc(f.cliente_ciudad || "")}<br>Provincia: ${esc(f.cliente_provincia || "")}<br>C.P.: ${esc(f.cliente_cp || "")}<br>NIF: ${esc(f.cliente_nif || "")}</div>
  <div><div class="num amar">${proforma ? "PROFORMA" + (f.proforma_ref ? " Nº " + esc(f.proforma_ref) : "") : "Nº DE FACTURA: " + (borrador ? "(se asigna al emitir)" : esc(f.numero))}</div><div class="fact ${rect || proforma ? "r" : ""}">${proforma ? "FACTURA PROFORMA" : rect ? "FACTURA RECTIFICATIVA" : "FACTURA"}</div>
   <div class="num amar">${proforma ? "Fecha" : "Fecha Factura"}: ${fDMA(f.fecha)}</div>${f.vencimiento && f.vencimiento !== f.fecha ? `<div class="num amar" style="margin-top:4px;font-weight:400">Vencimiento: ${fDMA(f.vencimiento)}</div>` : ""}</div></div>
 ${rect ? `<div class="pet amar" style="width:100%"><b>Rectifica la factura nº ${esc(orig ? orig.numero : "")}</b>${orig ? " de fecha " + fDMA(orig.fecha) : ""}${f.notas ? " · Motivo: " + esc(f.notas) : ""}</div>` : ""}
 <div class="pet amar">PETICIONARIO: ${esc(f.peticionario || "")}</div>
 ${f.descripcion ? `<div class="desc amar"><b>DESCRIPCION</b><small>${esc(f.descripcion)}</small></div>` : ""}
 <table><thead><tr class="t"><th colspan="${conPct ? 5 : 4}">${esc(titulo)}</th></tr>
  <tr class="h"><th>UNIDADES</th><th>DESCRIPCION</th><th>${conPct ? "Importe base" : "Precio"}</th>${conPct ? "<th>Comision</th>" : ""}<th>TOTAL</th></tr></thead>
  <tbody>${ls.map(fila).join("")}<tr><td colspan="${conPct ? 4 : 3}"><b>SUBTOTAL</b></td><td class="n"><b>${e2(base)}</b></td></tr></tbody></table>
 <table class="tot" style="width:62%;margin-left:38%"><tr><td class="et"><b>B. IMPONIBLE</b><br>${irpfP ? `IRPF (${pct(irpfP).replace(" %", "%")})<br>` : ""}IVA (${pct(ivaP).replace(" %", "%")})</td><td class="n" style="width:34%">${e2(base)}<br>${irpfP ? e2(irpf) + "<br>" : ""}${e2(iva)}</td></tr>
  <tr class="pagar"><td class="et">TOTAL A PAGAR</td><td class="n">${e2(total)}</td></tr></table>
 <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:16px"><div class="pago"><b>DETALLES DEL PAGO</b><br>Forma de pago: ${esc(f.forma_pago || em.forma_pago || "Transferencia")}${em.iban ? `<br>Numero de Cuenta: ${esc(em.iban)}` : ""}</div>${conQR && em.qr_posicion !== "arriba" ? bloqueQR : ""}</div>
 ${proforma ? `<div class="pie" style="font-size:10.5px;color:#333;margin-top:16px"><b>Documento sin validez fiscal.</b> Esta factura proforma no es una factura: no sirve para el pago ni para deducir el IVA. La factura definitiva se emitirá con su número correspondiente.</div>` : ""}
 ${f.hash && !borrador && !proforma ? `<div class="pie">Huella de la factura: ${esc(f.hash.slice(0, 16))}…</div>` : ""}
</div><script>window.onload=()=>setTimeout(()=>window.print(),400)</script></body></html>`;
  }
  // El logo va dentro de la factura (no depende de la conexión al imprimir)
  const logos = {};
  async function cargarLogo(ruta) {
    if (!ruta || logos[ruta]) return;
    try { const b = await (await fetch(ruta)).blob(); logos[ruta] = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); }); } catch (e) {}
  }
  async function abrirFactura(f, modo) {
    const w = window.open("", "_blank"); // se abre ya, para que el navegador no lo bloquee
    if (!w) return aviso("El navegador ha bloqueado la ventana: permite las ventanas emergentes para este sitio", true);
    await cargarLogo((f.emisor || emisor || {}).logo);
    w.document.write(htmlFactura(f, modo)); w.document.close();
  }

  /* ---------- Ventas que se pueden incluir (una línea por venta; las mensuales, una cuota) ---------- */
  function ventasFacturables() {
    return ventas.filter(v => !ventaAnulada(v) && esLiquidable(cuentaDe(proyDeVenta(v)))).map(v => {
      const raw = v._raw || v, mensual = raw.tipo_cobro === "mensual";
      const base = +raw.importe || 0, cdv = aLiquidar(raw);
      const enFacturas = facturas.filter(f => f.estado !== "anulada" && f.tipo !== "rectificativa" && (f.venta_ids || []).map(String).includes(String(raw.id)));
      const mes = fechaISO(new Date()).slice(0, 7), yaMes = enFacturas.some(f => String(f.fecha).slice(0, 7) === mes);
      const baja = mensual && raw.fin_cuotas && String(raw.fin_cuotas).slice(0, 10) < fechaISO(new Date());
      return {v: raw, mensual, base, cdv, pct: base ? r2(cdv / base * 100) : null, pendiente: mensual ? !yaMes && !baja : !enFacturas.length, yaMes, baja, enFacturas};
    }).filter(x => x.base > 0 && !x.baja);
  }

  /* ---------- Emitir (o rectificar) ---------- */
  window.emitirFactura = async function (opc = {}) {
    if (esLector()) return aviso("Modo solo lectura: no puedes emitir facturas", true);
    const em = await cargarEmisor();
    if (!em || !em.nif) return aviso("Faltan los datos fiscales del emisor (NIF, dirección…). Hay que cargarlos antes de emitir.", true);
    const rect = opc.rectifica ? facturas.find(x => +x.id === +opc.rectifica) : null, borr = opc.borrador || null;
    const previas = facturas.filter(f => f.cliente_nif).reduce((o, f) => (o[f.cliente] = f, o), {});
    let lineas = borr ? (borr.datos.lineas || []).map(l => ({...l})) : rect ? (rect.lineas && rect.lineas.length ? rect.lineas.map(l => l.tipo === "titulo" ? {...l} : {...l, base: -(+l.base || 0)}) : [{tipo: "linea", cantidad: 1, descripcion: "Anulación de la factura " + rect.numero, base: -(+rect.base || 0), pct: ""}])
      : [{tipo: "linea", cantidad: 1, descripcion: "", base: "", pct: ""}];
    let ventaIds = borr ? [...(borr.datos.venta_ids || [])] : [];
    const cuentas = [...new Set(proyectos.map(p => p.cuenta).filter(Boolean))];
    const c = borr ? borr.datos : rect || {};
    modal(`<h3>${rect ? "Factura rectificativa de " + esc(rect.numero) : borr ? "Borrador · " + esc(borr.cliente || "sin cliente") : "Nueva factura"}</h3>
      <p class="nota-ejemplo" style="margin-bottom:10px">${rect ? "Anula o corrige la factura original, que no se modifica. Lleva su propia serie (R-año/nº)." : "Guárdala como borrador mientras la preparas (se puede cambiar y borrar). Emítela cuando la vayas a enviar: entonces recibe su número y ya no se puede modificar ni borrar."}</p>
      <div class="rejilla-campos">
        ${rect ? "" : `<div class="campo"><label for="ef-tipo">Tipo</label><select id="ef-tipo">${Object.entries(TIPOS).map(([k, t]) => `<option value="${k}" ${k === (c.tipo || (window.CDV_DEMO ? "otra" : "liquidacion")) ? "selected" : ""}>${t}</option>`).join("")}</select></div>`}
        <div class="campo"><label for="ef-fecha">Fecha *</label><input id="ef-fecha" type="date" required value="${fechaISO(new Date())}" max="${fechaISO(new Date())}"></div>
        <div class="campo"><label for="ef-cliente">Cliente (nombre o razón social) *</label><input id="ef-cliente" required list="ef-clientes" value="${esc(c.cliente || "")}"><datalist id="ef-clientes">${Object.keys(previas).map(n => `<option value="${esc(n)}">`).join("")}</datalist></div>
        <div class="campo"><label for="ef-nif">NIF / CIF del cliente *</label><input id="ef-nif" required value="${esc(c.cliente_nif || "")}"></div>
        <div class="campo" style="grid-column:1/-1"><label for="ef-dir">Dirección</label><input id="ef-dir" value="${esc(c.cliente_direccion || "")}"></div>
        <div class="campo"><label for="ef-cp">C.P.</label><input id="ef-cp" value="${esc(c.cliente_cp || "")}"></div>
        <div class="campo"><label for="ef-ciudad">Ciudad</label><input id="ef-ciudad" value="${esc(c.cliente_ciudad || "")}"></div>
        <div class="campo"><label for="ef-prov">Provincia</label><input id="ef-prov" value="${esc(c.cliente_provincia || "")}"></div>
        <div class="campo"><label for="ef-cuenta">Cuenta (para tus informes)</label><select id="ef-cuenta">${cuentas.map(x => `<option ${(c.cuenta || "") === x ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></div>
        <div class="campo" style="grid-column:1/-1"><label for="ef-desc">Descripción (recuadro de arriba)</label><input id="ef-desc" value="${esc(c.descripcion || "")}" placeholder="p. ej. Comisiones cuotas DeCA diciembre 2026 · Remesa del 06/12/2026"></div>
        <div class="campo"><label for="ef-pet">Peticionario</label><input id="ef-pet" value="${esc(c.peticionario || "")}"></div>
        <div class="campo"><label for="ef-concepto">Título de la tabla (si no es liquidación)</label><input id="ef-concepto" value="${esc(c.concepto || "")}"></div>
      </div>
      ${rect ? "" : `<div style="display:flex;gap:8px;flex-wrap:wrap;margin:6px 0"><button type="button" class="btn" id="ef-ventas">+ Añadir ventas</button></div><div id="ef-panel-ventas"></div>`}
      <div class="tabla-env"><table><thead><tr><th style="width:60px">Uds.</th><th>Descripción</th><th class="num" style="width:110px">Importe base</th><th class="num" style="width:80px">% (opcional)</th><th class="num" style="width:100px">Total</th><th style="width:34px"></th></tr></thead><tbody id="ef-lineas"></tbody></table></div>
      <div style="display:flex;gap:8px;margin:6px 0 10px"><button type="button" class="btn" id="ef-mas">+ Línea</button><button type="button" class="btn" id="ef-titulo">+ Título de grupo</button></div>
      <div class="rejilla-campos">
        <div class="campo"><label for="ef-irpf">IRPF %</label><input id="ef-irpf" type="number" step="0.01" min="0" value="${c.irpf_pct != null ? c.irpf_pct : em.irpf_pct}"></div>
        <div class="campo"><label for="ef-iva">IVA %</label><input id="ef-iva" type="number" step="0.01" min="0" value="${c.iva_pct != null ? c.iva_pct : em.iva_pct}"></div>
        <div class="campo"><label for="ef-venc">Vencimiento</label><input id="ef-venc" type="date" value="${c.vencimiento && c.vencimiento >= fechaISO(new Date()) ? c.vencimiento : fechaISO(new Date())}"></div>
        <div class="campo"><label for="ef-pago">Forma de pago</label><input id="ef-pago" value="${esc(em.forma_pago || "Transferencia")}"></div>
        ${rect ? `<div class="campo" style="grid-column:1/-1"><label for="ef-tvf">Tipo de rectificativa (para el registro VERI*FACTU)</label><select id="ef-tvf">
          <option value="R1">R1 · Error fundado en derecho y art. 80 Uno, Dos y Seis de la Ley del IVA</option><option value="R2">R2 · Concurso de acreedores (art. 80 Tres)</option>
          <option value="R3">R3 · Créditos incobrables (art. 80 Cuatro)</option><option value="R4" selected>R4 · Resto de casos (errores, descuentos, devoluciones…)</option></select></div>` : ""}
        <div class="campo" style="grid-column:1/-1"><label for="ef-notas">${rect ? "Motivo de la rectificación *" : "Notas internas (no salen en la factura)"}</label><input id="ef-notas" ${rect ? "required" : ""} value="${esc(borr ? c.notas || "" : "")}"></div>
      </div>
      <p class="nota-ejemplo" id="ef-total" style="font-size:14px"></p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" id="ef-previa">Vista previa</button>${rect ? "" : `<button type="button" class="btn" id="ef-proforma">Factura proforma</button><button type="button" class="btn" id="ef-borrador">${borr ? "Guardar cambios del borrador" : "Guardar como borrador"}</button>`}</div>`, async () => {
      const p = datos();
      if (!p.cliente || !p.cliente_nif) return "Faltan el cliente o su NIF.";
      if (!p.lineas.some(l => l.tipo !== "titulo")) return "Añade al menos una línea.";
      if (p.lineas.some(l => l.tipo !== "titulo" && !String(l.descripcion || "").trim())) return "Hay una línea sin descripción.";
      if (rect && !p.notas) return "Indica el motivo de la rectificación.";
      const t = totales(p);
      if (!confirm(`Vas a emitir ${rect ? "una factura rectificativa" : "la factura"} a ${p.cliente} por ${e2(t.total)} (base ${e2(t.base)}).\n\nUna vez emitida no se puede modificar ni borrar. ¿Emitir?`)) return "No emitida.";
      const {data, error} = await sb.rpc("erp_emitir_factura", {p});
      if (error) return "No se pudo emitir: " + error.message;
      facturas.push(data); facturas.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
      if (borr) { await sb.from("erp_borradores").delete().eq("id", borr.id); borradores = borradores.filter(x => x.id !== borr.id); }
      aviso(`Factura ${data.numero} emitida`);
      setTimeout(() => abrirFactura(data), 200);
    }, rect ? "Emitir rectificativa" : "Emitir factura");

    const cuerpo = $("#ef-lineas");
    function pinta() {
      cuerpo.innerHTML = lineas.map((l, i) => l.tipo === "titulo"
        ? `<tr><td></td><td colspan="4"><input data-l="${i}" data-k="descripcion" value="${esc(l.descripcion || "")}" placeholder="Título de grupo (p. ej. Closer Javier Cerezo · 25%)" style="width:100%;font-weight:600"></td><td><button type="button" class="btn" data-quita="${i}" title="Quitar" style="padding:2px 8px">×</button></td></tr>`
        : `<tr><td><input data-l="${i}" data-k="cantidad" type="number" step="0.01" value="${esc(l.cantidad ?? 1)}" style="width:100%"></td><td><input data-l="${i}" data-k="descripcion" value="${esc(l.descripcion || "")}" style="width:100%"></td>
            <td><input data-l="${i}" data-k="base" type="number" step="0.01" value="${esc(l.base ?? "")}" style="width:100%;text-align:right"></td><td><input data-l="${i}" data-k="pct" type="number" step="0.01" value="${esc(l.pct ?? "")}" style="width:100%;text-align:right"></td>
            <td class="num" data-tot="${i}">${eur(totLinea(l))}</td><td><button type="button" class="btn" data-quita="${i}" title="Quitar" style="padding:2px 8px">×</button></td></tr>`).join("");
      cuerpo.querySelectorAll("input[data-l]").forEach(inp => inp.oninput = () => { const l = lineas[+inp.dataset.l]; l[inp.dataset.k] = inp.value; const td = cuerpo.querySelector(`[data-tot="${inp.dataset.l}"]`); if (td) td.textContent = eur(totLinea(l)); calc(); });
      cuerpo.querySelectorAll("[data-quita]").forEach(b => b.onclick = () => { lineas.splice(+b.dataset.quita, 1); pinta(); calc(); });
      calc();
    }
    function datos() {
      const tipo = rect ? "rectificativa" : $("#ef-tipo").value;
      return {tipo, fecha: $("#ef-fecha").value, cliente: $("#ef-cliente").value.trim(), cliente_nif: $("#ef-nif").value.trim(), cliente_direccion: $("#ef-dir").value.trim(),
        cliente_cp: $("#ef-cp").value.trim(), cliente_ciudad: $("#ef-ciudad").value.trim(), cliente_provincia: $("#ef-prov").value.trim(), cuenta: $("#ef-cuenta").value,
        descripcion: $("#ef-desc").value.trim(), peticionario: $("#ef-pet").value.trim(), concepto: $("#ef-concepto").value.trim(),
        lineas: lineas.filter(l => l.tipo === "titulo" ? String(l.descripcion || "").trim() : true).map(l => l.tipo === "titulo" ? {tipo: "titulo", descripcion: l.descripcion} : {tipo: "linea", cantidad: +l.cantidad || 1, descripcion: String(l.descripcion || "").trim(), base: +l.base || 0, pct: l.pct === "" || l.pct == null ? "" : +l.pct}),
        irpf_pct: +$("#ef-irpf").value || 0, iva_pct: +$("#ef-iva").value || 0, vencimiento: $("#ef-venc").value || null, forma_pago: $("#ef-pago").value.trim(),
        notas: $("#ef-notas").value.trim(), venta_ids: ventaIds, rectifica_id: rect ? rect.id : null, tipo_verifactu: rect && $("#ef-tvf") ? $("#ef-tvf").value : null};
    }
    function totales(p) { const base = r2(p.lineas.filter(l => l.tipo !== "titulo").reduce((s, l) => s + totLinea(l), 0)); const iva = r2(base * p.iva_pct / 100), irpf = r2(base * p.irpf_pct / 100); return {base, iva, irpf, total: r2(base + iva - irpf)}; }
    function calc() { const p = datos(), t = totales(p); $("#ef-total").innerHTML = `Base ${eur(t.base)} · IVA ${eur(t.iva)}${t.irpf ? ` · IRPF −${eur(t.irpf)}` : ""} · <b>Total ${eur(t.total)}</b>`; }
    $("#ef-mas").onclick = () => { lineas.push({tipo: "linea", cantidad: 1, descripcion: "", base: "", pct: ""}); pinta(); };
    $("#ef-titulo").onclick = () => { lineas.push({tipo: "titulo", descripcion: ""}); pinta(); };
    ["#ef-irpf", "#ef-iva"].forEach(k => $(k).oninput = calc);
    const comoFactura = () => { const p = datos(); const t = totales(p); return {...p, numero: "", base: t.base, emisor: em, proforma_ref: borr ? "P-" + borr.id : "", lineas: p.lineas.map(l => l.tipo === "titulo" ? l : {...l, total: totLinea(l)})}; };
    $("#ef-previa").onclick = () => abrirFactura(comoFactura(), "borrador");
    const bp = $("#ef-proforma"); if (bp) bp.onclick = () => abrirFactura(comoFactura(), "proforma");
    const bb = $("#ef-borrador"); if (bb) bb.onclick = async () => {
      const p = datos(), t = totales(p), fila = {datos: p, cliente: p.cliente || null, base: t.base, actualizado: new Date().toISOString()};
      const q = borr ? sb.from("erp_borradores").update(fila).eq("id", borr.id) : sb.from("erp_borradores").insert(fila);
      const {data, error} = await q.select().single();
      if (error) return aviso("No se pudo guardar el borrador: " + error.message, true);
      borradores = borradores.filter(x => x.id !== data.id).concat(data);
      aviso("Borrador guardado"); cerrarCapa(); render();
    };
    // Al escribir un cliente ya facturado, rellena sus datos
    $("#ef-cliente").onchange = () => { const f = previas[$("#ef-cliente").value.trim()]; if (!f) return;
      [["#ef-nif", "cliente_nif"], ["#ef-dir", "cliente_direccion"], ["#ef-cp", "cliente_cp"], ["#ef-ciudad", "cliente_ciudad"], ["#ef-prov", "cliente_provincia"]].forEach(([s, k]) => { if (!$(s).value) $(s).value = f[k] || ""; });
      if (f.cuenta) $("#ef-cuenta").value = f.cuenta; };
    const bv = $("#ef-ventas");
    if (bv) bv.onclick = () => {
      const lista = ventasFacturables().filter(x => $("#ef-tipo").value !== "liquidacion" || x.cdv > 0), pan = $("#ef-panel-ventas");
      if (!lista.length) { pan.innerHTML = `<p class="nota-ejemplo">No hay ventas con importe para CDV by JCerezo.</p>`; return; }
      const liq = $("#ef-tipo").value === "liquidacion";
      pan.innerHTML = `<div class="bloque" style="margin:6px 0 10px;max-height:260px;overflow:auto"><p style="font-size:12px;color:var(--texto3);margin:0 0 6px">${liq ? "Liquidación de comisiones: cada venta va con su importe y el % que le corresponde a CDV by JCerezo." : "Factura al cliente: cada venta va por su importe completo (de las mensuales, una cuota). Para liquidar comisiones, elige antes el tipo «Liquidación de comisiones»."} Marcadas: las pendientes de facturar.</p>
        ${lista.map((x, i) => `<label style="display:flex;gap:8px;align-items:flex-start;padding:3px 0;font-size:13px"><input type="checkbox" data-vf="${i}" ${x.pendiente ? "checked" : ""}><span>${esc(x.v.cliente)} · ${esc(x.v.proyecto || "")}${x.mensual ? " · cuota mensual" : ""} — ${liq ? `${eur(x.base)} × ${pct(x.pct)} = <b>${eur(x.cdv)}</b>` : `<b>${eur(x.base)}</b>`}${x.v.closer ? ` <small style="color:var(--texto3)">(closer ${esc(x.v.closer)})</small>` : ""}${x.yaMes ? ` <small style="color:var(--aviso)">ya facturada este mes</small>` : !x.mensual && x.enFacturas.length ? ` <small style="color:var(--aviso)">ya en ${esc(x.enFacturas.map(f => f.numero).join(", "))}</small>` : ""}</span></label>`).join("")}
        <button type="button" class="btn btn-oro" id="ef-anadir" style="margin-top:6px">Añadir las marcadas</button></div>`;
      $("#ef-anadir").onclick = () => {
        const sel = [...pan.querySelectorAll("[data-vf]:checked")].map(i => lista[+i.dataset.vf]);
        if (!sel.length) return;
        lineas = lineas.filter(l => l.tipo === "titulo" || String(l.descripcion || "").trim() || +l.base);
        if ($("#ef-tipo").value === "liquidacion") {
          // Liquidación de comisiones (como la de Elocrea): por closer, importe de la venta × % que corresponde a CDV by JCerezo
          const grupos = {}; sel.forEach(x => { const k = x.v.closer || "Sin closer"; (grupos[k] = grupos[k] || []).push(x); });
          Object.entries(grupos).forEach(([closer, xs]) => {
            const ps = [...new Set(xs.map(x => x.pct))];
            lineas.push({tipo: "titulo", descripcion: `Closer ${closer}${ps.length === 1 ? " · " + pct(ps[0]).replace(" %", "%") : ""}`});
            xs.forEach(x => lineas.push({tipo: "linea", cantidad: 1, descripcion: x.v.cliente, base: x.base, pct: x.pct}));
          });
        } else {
          // Factura de la venta al cliente: el importe completo (de las mensuales, una cuota)
          sel.forEach(x => lineas.push({tipo: "linea", cantidad: 1, descripcion: [x.v.producto || x.v.proyecto, x.mensual ? "cuota mensual" : ""].filter(Boolean).join(" · ") || "Servicio", base: x.base, pct: ""}));
          if (!$("#ef-cliente").value.trim() && sel.length) { $("#ef-cliente").value = sel[0].v.cliente; $("#ef-cliente").onchange(); }
        }
        sel.forEach(x => { if (!ventaIds.includes(x.v.id)) ventaIds.push(x.v.id); });
        pan.innerHTML = ""; pinta();
      };
    };
    pinta();
  };

  /* ---------- Ver una factura emitida: imprimir, cobro, rectificar ---------- */
  window.verFacturaERP = function (f) {
    const rect = facturas.find(x => x.tipo === "rectificativa" && +x.rectifica_id === +f.id);
    modal(`<h3>Factura ${esc(f.numero)}${f.tipo === "rectificativa" ? " · rectificativa" : ""}</h3>
      <p style="margin:0 0 10px">${esc(f.cliente)}${f.cliente_nif ? " · " + esc(f.cliente_nif) : ""}<br><small style="color:var(--texto3)">${fF(f.fecha)} · base ${eur(f.base)} · total ${eur(f.total)}${rect ? ` · rectificada por ${esc(rect.numero)}` : ""}</small></p>
      <p class="nota-ejemplo" style="margin-bottom:10px">Emitida desde el ERP: no se puede modificar ni borrar. Solo cambian el cobro y las notas internas.</p>
      ${f.hash ? `<p style="font-size:12px;color:var(--texto3);margin:0 0 10px">Registro de facturación${f.tipo_verifactu ? " " + esc(f.tipo_verifactu) : ""} · huella ${esc(f.hash.slice(0, 12))}…${f.hash_anterior ? " · encadenada con la anterior" : " · primera de la cadena"} · no enviado a la AEAT (VERI*FACTU apagado)</p>` : ""}
      ${esLector() ? "" : `<div class="rejilla-campos">
        <div class="campo"><label for="vf-estado">Cobro</label><select id="vf-estado"><option value="emitida" ${f.estado === "emitida" ? "selected" : ""}>Pendiente de cobro</option><option value="cobrada" ${f.estado === "cobrada" ? "selected" : ""}>Cobrada</option></select></div>
        <div class="campo"><label for="vf-cobro">Fecha de cobro</label><input id="vf-cobro" type="date" value="${f.fecha_cobro || ""}"></div>
        <div class="campo" style="grid-column:1/-1"><label for="vf-notas">Notas internas</label><input id="vf-notas" value="${esc(f.notas || "")}"></div></div>`}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px"><button type="button" class="btn" id="vf-ver">Ver / imprimir (PDF)</button>
        ${esLector() || f.tipo === "rectificativa" || rect || f.estado === "anulada" ? "" : `<button type="button" class="btn" id="vf-rect">Emitir rectificativa</button>`}
        ${esLector() || rect || f.estado === "anulada" ? "" : `<button type="button" class="btn" id="vf-anular" style="border-color:var(--mal);color:var(--mal)">Anular (emitida por error)</button>`}</div>
      ${f.estado === "anulada" ? `<p class="nota-ejemplo" style="margin-top:10px;border-color:var(--mal)">Factura anulada. ${esc(f.notas || "")}</p>` : ""}`, async () => {
      if (esLector()) return;
      const est = $("#vf-estado").value, fila = {estado: est, fecha_cobro: est === "cobrada" ? ($("#vf-cobro").value || fechaISO(new Date())) : null, notas: $("#vf-notas").value.trim() || null};
      const {data, error} = await sb.from("facturas").update(fila).eq("id", f.id).select().single();
      if (error) return "No se pudo guardar: " + error.message;
      Object.assign(f, data); aviso("Factura actualizada");
    }, esLector() ? "Cerrar" : "Guardar");
    $("#vf-ver").onclick = () => abrirFactura(f);
    const br = $("#vf-rect"); if (br) br.onclick = () => { cerrarCapa(); setTimeout(() => emitirFactura({rectifica: f.id}), 50); };
    const ba = $("#vf-anular"); if (ba) ba.onclick = async () => {
      const motivo = prompt(`Anular la factura ${f.numero}\n\nÚsalo solo si la factura NO debió emitirse (duplicada, cliente equivocado, emitida por error). Si la factura era correcta y hay que cambiar importes o datos, usa «Emitir rectificativa».\n\nSe crea un registro de anulación que no se puede deshacer. Motivo:`);
      if (motivo === null) return; if (!motivo.trim()) return aviso("Indica el motivo de la anulación", true);
      const {data, error} = await sb.rpc("erp_anular_factura", {p_id: f.id, p_motivo: motivo.trim()});
      if (error) return aviso("No se pudo anular: " + error.message, true);
      Object.assign(f, data); aviso(`Factura ${f.numero} anulada`); cerrarCapa(); render();
    };
  };
  window.abrirFacturaERP = abrirFactura;

  /* ---------- Registros VERI*FACTU: lista, comprobación de la cadena, cola de envío y exportación ---------- */
  const ENVIO = {no_enviado: ["No enviado (VERI*FACTU apagado)", "p-neutro"], pendiente: ["En cola de envío", "p-aviso"], enviado: ["Enviado, sin respuesta", "p-aviso"],
    aceptado: ["Aceptado por la AEAT", "p-ok"], aceptado_con_errores: ["Aceptado con errores", "p-aviso"], rechazado: ["Rechazado", "p-mal"]};
  window.verRegistrosVF = async function () {
    const [rg, ver, em] = await Promise.all([sb.from("erp_registros").select("*").order("id"), sb.rpc("erp_verificar_cadena"), cargarEmisor()]);
    if (rg.error) return aviso("No se pudieron cargar los registros: " + rg.error.message, true);
    const regs = rg.data || [], chk = {}; (ver.data || []).forEach(v => chk[v.id] = v);
    const malos = regs.filter(r => chk[r.id] && !(chk[r.id].huella_ok && chk[r.id].enlace_ok && chk[r.id].factura_ok));
    const cuenta = (k) => regs.filter(r => r.estado_envio === k).length;
    modal(`<h3>Registros de facturación VERI*FACTU</h3>
      <div class="cifras" style="margin-bottom:10px"><div class="cifra"><div class="etiq">Registros</div><div class="num">${regs.length}</div><div class="det">${regs.filter(r => r.tipo_registro === "alta").length} altas · ${regs.filter(r => r.tipo_registro === "anulacion").length} anulaciones</div></div>
        <div class="cifra ${malos.length ? "alerta" : "bien"}"><div class="etiq">Cadena</div><div class="num">${ver.error ? "?" : malos.length ? "✗" : "✓"}</div><div class="det">${ver.error ? "no se pudo comprobar" : malos.length ? malos.length + " registro(s) con problemas" : "íntegra: huellas y enlaces correctos"}</div></div>
        <div class="cifra"><div class="etiq">Envío a la AEAT</div><div class="num">${em && em.verifactu_activo ? cuenta("pendiente") + cuenta("rechazado") : "—"}</div><div class="det">${em && em.verifactu_activo ? `${cuenta("pendiente")} en cola · ${cuenta("rechazado")} rechazados · ${cuenta("aceptado")} aceptados` : "VERI*FACTU apagado: no se envía nada"}</div></div></div>
      <div class="tabla-env" style="max-height:50vh;overflow:auto"><table><thead><tr><th>#</th><th>Tipo</th><th>Factura</th><th>Fecha</th><th class="num">Importe total</th><th>Huella</th><th>Comprobación</th><th>Envío</th></tr></thead><tbody>
        ${regs.length ? regs.slice().reverse().map(r => { const c = chk[r.id], ok = c && c.huella_ok && c.enlace_ok && c.factura_ok, e = ENVIO[r.estado_envio] || [r.estado_envio, "p-neutro"];
          return `<tr><td>${r.id}</td><td>${r.tipo_registro === "alta" ? "Alta " + esc(r.tipo_factura || "") : "Anulación"}${r.motivo ? `<small style="display:block;color:var(--texto3);max-width:200px;white-space:normal">${esc(r.motivo)}</small>` : ""}</td><td><b style="font-weight:600">${esc(r.num_serie)}</b></td><td>${fF(r.fecha_expedicion)}</td><td class="num">${r.importe_total != null ? eur(r.importe_total) : "—"}</td>
            <td><code style="font-size:11px" title="${esc(r.huella)}">${esc(r.huella.slice(0, 12))}…</code></td><td>${!c ? "—" : ok ? `<span class="pildora p-ok">Correcta</span>` : `<span class="pildora p-mal">${!c.huella_ok ? "Huella alterada" : !c.enlace_ok ? "Cadena rota" : "No cuadra con la factura"}</span>`}</td>
            <td><span class="pildora ${e[1]}">${e[0]}</span>${r.respuesta ? `<small style="display:block;color:var(--mal)">${esc(r.respuesta)}</small>` : ""}${em && em.verifactu_activo && r.estado_envio === "rechazado" && !esLector() ? `<button type="button" class="btn" style="padding:2px 8px;font-size:11px;margin-top:4px" data-reintentar="${r.id}">Reintentar</button>` : ""}</td></tr>`; }).join("")
          : `<tr><td colspan="8">Todavía no hay registros: se crean al emitir facturas desde el ERP.</td></tr>`}</tbody></table></div>
      <p style="font-size:12px;color:var(--texto3);margin:8px 0">Los registros no se pueden modificar ni borrar. La comprobación recalcula cada huella y su enlace con el registro anterior: si alguien tocara un registro, saldría aquí.</p>
      <button type="button" class="btn" id="vf-exportar">Exportar a Excel (CSV)</button>`, async () => {}, "Cerrar");
    $("#f-modal").style.maxWidth = "min(1100px, 96vw)"; $("#f-modal").style.width = "100%";
    $("#vf-exportar").onclick = () => {
      const cab = ["Registro", "Tipo", "Tipo factura", "NIF emisor", "Nº factura", "Fecha expedición", "Cuota total", "Importe total", "Fecha-hora generación", "Huella", "Huella anterior", "Motivo", "Estado envío", "Comprobación"];
      const fil = regs.map(r => { const c = chk[r.id]; return [r.id, r.tipo_registro, r.tipo_factura || "", r.nif_emisor, r.num_serie, fDMA(r.fecha_expedicion), r.cuota_total ?? "", r.importe_total ?? "", r.fecha_hora_huso, r.huella, r.huella_anterior || "", r.motivo || "", r.estado_envio, !c ? "" : c.huella_ok && c.enlace_ok && c.factura_ok ? "Correcta" : "ERROR"]; });
      const csv = "\ufeff" + [cab, ...fil].map(f => f.map(v => `"${String(v).replace(/"/g, '""').replace(/^(\d+)\.(\d+)$/, "$1,$2")}"`).join(";")).join("\r\n");
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], {type: "text/csv;charset=utf-8"})); a.download = `Registros VERI-FACTU ${fechaISO(new Date())}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    document.querySelectorAll("[data-reintentar]").forEach(b => b.onclick = async () => {
      const {error} = await sb.rpc("erp_reintentar_envio", {p_id: +b.dataset.reintentar});
      if (error) return aviso("No se pudo: " + error.message, true);
      aviso("Registro puesto de nuevo en la cola"); verRegistrosVF();
    });
  };

  /* ---------- Borradores ---------- */
  let borradores = [];
  window.cargarBorradores = async () => {
    const {data, error} = await sb.from("erp_borradores").select("*").order("actualizado", {ascending: false});
    borradores = error ? [] : data || [];
    if (typeof vista !== "undefined" && vista === "ventas") render();
  };
  window.htmlBorradores = () => !borradores.length ? "" : `<div style="margin-top:12px"><div class="etiq" style="margin-bottom:6px">Borradores (sin número · no cuentan en las cifras)</div><ul class="lista">
    ${borradores.map(b => `<li style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap"><span><b style="font-weight:600">${esc(b.cliente || "Sin cliente")}</b> · ${eur(b.base)} de base<small style="display:block;color:var(--texto3)">${esc(TIPOS[b.datos.tipo] || "")} · guardado ${fF(b.actualizado)}</small></span>
      <span style="display:flex;gap:6px;flex-wrap:wrap">${esLector() ? "" : `<button class="btn btn-oro" style="padding:3px 10px;font-size:12px" data-borr-abrir="${b.id}">Abrir y emitir</button>`}<button class="btn" style="padding:3px 10px;font-size:12px" data-borr-proforma="${b.id}">Proforma</button>${esLector() ? "" : `<button class="btn" style="padding:3px 10px;font-size:12px" data-borr-borrar="${b.id}">Borrar</button>`}</span></li>`).join("")}</ul></div>`;
  document.addEventListener("click", async (e) => {
    const t = e.target.closest("[data-borr-abrir],[data-borr-proforma],[data-borr-borrar]"); if (!t) return;
    const id = +(t.dataset.borrAbrir || t.dataset.borrProforma || t.dataset.borrBorrar), b = borradores.find(x => +x.id === id); if (!b) return;
    if (t.dataset.borrAbrir) return emitirFactura({borrador: b});
    if (t.dataset.borrProforma) { await cargarEmisor(); const d = b.datos; return abrirFactura({...d, numero: "", fecha: fechaISO(new Date()), base: b.base, emisor: emisor, proforma_ref: "P-" + b.id, lineas: (d.lineas || []).map(l => l.tipo === "titulo" ? l : {...l, total: totLinea(l)})}, "proforma"); }
    if (!confirm(`¿Borrar el borrador de ${b.cliente || "sin cliente"}? Es un borrador: no tiene número y no deja huecos.`)) return;
    const {error} = await sb.from("erp_borradores").delete().eq("id", b.id);
    if (error) return aviso("No se pudo borrar: " + error.message, true);
    borradores = borradores.filter(x => x.id !== b.id); aviso("Borrador borrado"); render();
  });
  // Facturas vencidas y sin cobrar (para el Panel)
  window.facturasVencidas = () => facturas.filter(f => f.emitida_erp && f.estado === "emitida" && f.tipo !== "rectificativa" && f.vencimiento && f.vencimiento < fechaISO(new Date()) && !facturas.some(x => x.tipo === "rectificativa" && +x.rectifica_id === +f.id));
})();
