// @ts-nocheck
// Informe semanal de actividad comercial de CDV by JCerezo (doc 24, A4).
// Cada lunes a primera hora (pg_cron → esta función) genera el informe de la semana anterior en Excel y PDF,
// con el formato y el logo de CDV by JCerezo, y lo envía a javier@cdvbyjcerezo.com por el SMTP de IONOS.
// También la llama el botón «✉ Enviar por correo» del CRM (solo el director) con el periodo y filtros de la pantalla.
// ARCHIVO GENERADO: no editar a mano. Se crea con «node scripts/build-informe.mjs» a partir de
// scripts/informe-semanal.plantilla.ts y crm/informe-nucleo.js (el mismo cálculo que la pantalla del CRM).
// Secretos: SMTP_PASS (ya existe), INFORME_CRON_SECRET (clave para pg_cron). Opcionales: INFORME_PARA, INFORME_SMTP_USER, INFORME_SMTP_PASS.
import nodemailer from "npm:nodemailer@6.9.14";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import ExcelJS from "npm:exceljs@4.4.0";
import * as PDFLib from "npm:pdf-lib@1.17.1";

// Núcleo copiado de crm/informe-nucleo.js
/* Informe de actividad comercial de CDV by JCerezo (doc 24, A3 y A4).
   Núcleo común: lo usan la pantalla «Informe» del CRM y la función de Supabase «informe-semanal» (envío de cada lunes),
   para que las cifras sean siempre las mismas. Sin dependencias: ExcelJS y pdf-lib se pasan como parámetro.
   OJO: si se cambia este archivo, ejecutar «node scripts/build-informe.mjs» para regenerar la función de Supabase. */
(function (raiz) {
  "use strict";
  const GANADO = "Cierre ganado", PERDIDO = "Cierre perdido", NO_INTERESA = "Descartado";
  const MOT_NC_CORREO = "No contacto por correo", MOT_NC_TOTAL = "No contacto (correo + 3 llamadas)";
  const ETAPAS = ["Nuevo", "No contesta", "Contactado", "Info enviada", "Seguimiento", "Reunión", "Propuesta", "Negociación", GANADO, PERDIDO, NO_INTERESA];
  const PERIODOS = [["semana", "Semana"], ["quincena", "Quincena"], ["mes", "Mes"], ["trimestre", "Trimestre"], ["semestre", "Semestre"], ["anio", "Año"]];
  const ORO = "C9A227", ORO2 = "E2B84A", NEGRO = "0D0D12";
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const fechaISO = (d) => { const x = new Date(d); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  const fDMA = (s) => s ? String(s).slice(0, 10).split("-").reverse().join("/") : "";
  const eur = (n) => (Number(n) || 0).toLocaleString("de-DE", {minimumFractionDigits: 2, maximumFractionDigits: 2}) + " €";
  const normEmp = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\b(s\.?l\.?u?|s\.?a\.?|sl|sa)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const aFecha = (s) => s ? new Date(s + (s.length === 10 ? "T00:00" : "")) : null;
  const esJavier = (n) => /^javier(\s+cerezo)?$/i.test(String(n || "").trim());
  const grupoVariante = (p) => { const m = /(?:^|\n)\s*Variante:\s*([^\n·]+)/i.exec(p.notas || ""); return m ? m[1].trim().toLowerCase() : null; };
  const NOTA_AUTO = /^(Lead creado|Propuesta |Pedido |📄|Compra apuntada|Ha descargado|Contacto nuevo desde|⚠|✓ Verificación|Verificación desmarcada|Informe CEREZUS)/i;
  const RX_CORREO = /\b(correo|e-?mail|mail|emails?)\b/i, RX_LLAM = /\b(llam(o|é|e|ó|ada|adas|ar|amos)|telefone|hablado por tel)/i;

  /* Rango [ini, fin) del periodo; desp = cuántos periodos hacia atrás desde el actual */
  function rango(per, desp, hoy) {
    const h = hoy ? new Date(hoy) : new Date(); h.setHours(0, 0, 0, 0); let ini, fin;
    if (per === "semana") { ini = new Date(h); ini.setDate(h.getDate() - ((h.getDay() + 6) % 7) - 7 * desp); fin = new Date(ini); fin.setDate(ini.getDate() + 7); }
    else if (per === "quincena") { let y = h.getFullYear(), n = h.getMonth() * 2 + (h.getDate() > 15 ? 1 : 0) - desp; y += Math.floor(n / 24); n = ((n % 24) + 24) % 24; const m = Math.floor(n / 2), q = n % 2;
      ini = new Date(y, m, q ? 16 : 1); fin = q ? new Date(y, m + 1, 1) : new Date(y, m, 16); }
    else { const meses = {mes: 1, trimestre: 3, semestre: 6, anio: 12}[per] || 1; const m0 = Math.floor(h.getMonth() / meses) * meses; ini = new Date(h.getFullYear(), m0 - meses * desp, 1); fin = new Date(ini.getFullYear(), ini.getMonth() + meses, 1); }
    return [ini, fin];
  }
  const nomRango = ([a, b]) => { const f = new Date(b); f.setDate(f.getDate() - 1); return fDMA(fechaISO(a)) + " – " + fDMA(fechaISO(f)); };

  function clasificarAct(a) {
    if (a.tipo === "correo") { const m = String(a.texto).match(/^([123])/); return {k: "correo", n: m ? +m[1] : 0, est: false}; }
    if (a.tipo === "llamada") { const t = String(a.texto); return {k: "llamada", est: false, res: /^no contest/i.test(t) ? "No contesta" : /^no interesad/i.test(t) ? "No interesado" : /^interesad/i.test(t) ? "Interesado" : /^contest/i.test(t) ? "Contesta" : "Otra"}; }
    if (a.tipo === "reunion") return {k: "reunion", est: false};
    if (a.tipo === "whatsapp") return {k: "whatsapp", est: false};
    if (a.tipo === "nota" && !NOTA_AUTO.test(String(a.texto || ""))) {
      if (RX_LLAM.test(a.texto)) return {k: "llamada", est: true, res: /no (lo |me )?(contest|coge)/i.test(a.texto) ? "No contesta" : "Sin dato (nota)"};
      if (RX_CORREO.test(a.texto)) return {k: "correo", n: 0, est: true};
      return {k: "nota", est: false};
    }
    return null;
  }
  function etapaDeAct(a) { const t = String(a.texto || ""); let m = t.match(/→\s*([^(]+?)\s*(?:\((.*)\))?\s*$/); if (m) return {etapa: m[1].trim(), motivo: m[2] || ""}; m = t.match(/^Etapa:\s*([^(]+?)\s*(?:\((.*)\))?$/); return m ? {etapa: m[1].trim(), motivo: ""} : null; }

  /* ctx = {leads, compras, presupuestos, ventas (sin escalar), act, reu, proyectos, perfiles, productos, verComisiones} */
  function crear(ctx) {
    const leads = ctx.leads || [], compras = ctx.compras || [], presupuestos = ctx.presupuestos || [], ventas = ctx.ventas || [], act = ctx.act || [], reu = ctx.reu || [];
    const proyectos = ctx.proyectos || [], perfiles = ctx.perfiles || [], productos = ctx.productos || [];
    const L = new Map(leads.map(l => [l.id, l]));
    const cuentaDe = (id) => (proyectos.find(p => p.id === id) || {}).cuenta || "Sin cuenta";
    const pasaFiltro = (id, f) => f === "todos" || (f.startsWith("cuenta:") ? cuentaDe(id) === f.slice(7) : id === f);
    const nomPersona = (id) => (perfiles.find(p => p.id === id) || {}).nombre || "—";
    const nomProy = (id) => (proyectos.find(p => p.id === id) || {}).nombre || "Sin proyecto";
    const prodDeVenta = (v) => { const n = String(v.producto || v.proyecto || "").trim().toLowerCase(); return productos.find(x => String(x.nombre).toLowerCase() === n) || null; };
    const proyDeVenta = (v) => { const n = String(v.proyecto || "").trim().toLowerCase(); const p = proyectos.find(x => x.id === n || String(x.nombre).toLowerCase() === n); if (p) return p.id; const pr = prodDeVenta(v); return pr ? pr.proyecto_id : null; };
    const ventaAnulada = (v) => /^ANULADA/i.test(String(v.notas || "")) || (v.crm_compra_id && (compras.find(c => c.id === v.crm_compra_id) || {}).estado === "anulado");
    const reparto = (v) => [[v.closer, v.com_closer], [v.closer2, v.com_closer2], [v.setter, v.com_setter]].filter(x => x[0]).map(([nombre, c]) => ({nombre, com: +c || 0}));
    /* Fechas en que se devenga cada venta: una sola (fecha de cobro) o una por cuota mensual */
    const devengos = (v) => {
      const f0 = String(v.inicio_cuotas || v.fecha_cobro || "").slice(0, 10); if (!f0) return [];
      if (v.tipo_cobro !== "mensual") return [String(v.fecha_cobro || f0).slice(0, 10)];
      const ini = aFecha(f0), fin = v.fin_cuotas ? aFecha(String(v.fin_cuotas).slice(0, 10)) : new Date(), out = [];
      for (let d = new Date(ini); d <= fin && out.length < 240; d.setMonth(d.getMonth() + 1)) out.push(fechaISO(d));
      return out;
    };
    const existenteEn = (l, fecha) => { if (!l) return false; const k = normEmp(l.empresa), f = String(fecha).slice(0, 10);
      const ids = leads.filter(x => x.id === l.id || (k && normEmp(x.empresa) === k)).map(x => x.id);
      return compras.some(c => ids.includes(c.lead_id) && c.estado !== "anulado" && c.estado !== "presupuesto" && String(c.fecha || "").slice(0, 10) < f); };

    /* Correos exactos: por botón o por cambio de etapa (Contactado = 1.º, Info enviada = 2.º, Seguimiento = 3.º).
       Cada correo de cada lead cuenta una sola vez, en la fecha en que se apuntó por primera vez. */
    const ETAPA_CORREO = {"Contactado": 1, "Info enviada": 2, "Seguimiento": 3};
    const primerCorreo = new Map(), diasCorreo = new Set();
    act.slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))).forEach(a => {
      let n = 0;
      if (a.tipo === "correo") { const m = String(a.texto).match(/^([123])/); n = m ? +m[1] : 0; }
      if (a.tipo === "etapa") { const e = etapaDeAct(a); n = e ? ETAPA_CORREO[e.etapa] || 0 : 0; }
      if (!n) return; diasCorreo.add(a.lead_id + "|" + String(a.fecha).slice(0, 10));
      const k = a.lead_id + "|" + n; if (!primerCorreo.has(k)) primerCorreo.set(k, a);
    });
    function calc([ini, fin], proy, com) {
      const dentro = (f) => { if (!f) return false; const d = new Date(String(f).length === 10 ? f + "T12:00:00" : f); return d >= ini && d < fin; };
      const leadOk = (l) => l && pasaFiltro(l.proyecto_id, proy);
      const delCom = (l) => com === "todos" || (l && (l.closer_id === com || l.setter_id === com));
      const r = {nuevos: 0, tocados: new Set(), c1: 0, c2: 0, c3: 0, cEst: 0, cSinN: 0, llN: 0, llE: 0, llEst: 0, llRes: {}, reuCal: 0, reuReg: 0, wa: 0,
        pzN: 0, pzImp: 0, ganN: 0, ganImp: 0, perN: 0, perImp: 0, perMot: {}, descNC: 0, descNCDef: 0, descOtros: 0, comCDV: 0, comEq: 0, notasEst: [], ganados: [], perdidos: []};
      leads.forEach(l => { if (leadOk(l) && delCom(l) && dentro(l.creado)) r.nuevos++; });
      act.forEach(a => {
        if (!dentro(a.fecha)) return; const l = L.get(a.lead_id); if (!leadOk(l)) return;
        if (a.tipo === "etapa") {
          const e = etapaDeAct(a); if (!e) return;
          if (com === "todos" || a.autor_id === com) {
            r.tocados.add(a.lead_id);
            const n = ETAPA_CORREO[e.etapa]; if (n && primerCorreo.get(a.lead_id + "|" + n) === a) r["c" + n]++;
            if (e.etapa === "No contesta") r.descNC++;
          }
          if (!delCom(l)) return;
          if (e.etapa === GANADO) { const imp = r2(compras.filter(c => c.lead_id === l.id && c.estado !== "anulado" && c.estado !== "presupuesto").reduce((s, c) => s + (+c.importe || 0), 0)) || +l.valor || 0; r.ganN++; r.ganImp += imp; r.ganados.push([l, imp, a.fecha]); }
          if (e.etapa === PERDIDO) { const imp = +l.valor || 0, m = e.motivo || "Sin motivo"; r.perN++; r.perImp += imp; r.perMot[m] = (r.perMot[m] || 0) + 1; r.perdidos.push([l, imp, m, a.fecha]); }
          if (e.etapa === NO_INTERESA) { if (/^duplicad/i.test(String(e.motivo || "").trim())) return; if (e.motivo === MOT_NC_CORREO) r.descNC++; else if (e.motivo === MOT_NC_TOTAL) r.descNCDef++; else r.descOtros++; }
          return;
        }
        if (com !== "todos" && a.autor_id !== com) return;
        const c = clasificarAct(a); if (!c) return;
        r.tocados.add(a.lead_id);
        if (c.k === "correo") {
          if (c.est) { if (!diasCorreo.has(a.lead_id + "|" + String(a.fecha).slice(0, 10))) { r.cEst++; r.notasEst.push(["Correo", l, a]); } }
          else if (c.n && primerCorreo.get(a.lead_id + "|" + c.n) === a) r["c" + c.n]++; else if (!c.n) r.cSinN++;
        }
        if (c.k === "llamada") { const ex = /cliente existente/.test(a.texto) || (!/cliente nuevo/.test(a.texto) && existenteEn(l, a.fecha)); if (ex) r.llE++; else r.llN++; if (c.est) { r.llEst++; r.notasEst.push(["Llamada", l, a]); } r.llRes[c.res] = (r.llRes[c.res] || 0) + 1; }
        if (c.k === "reunion") r.reuReg++;
        if (c.k === "whatsapp") r.wa++;
      });
      const ahora = new Date();
      reu.forEach(m => { const l = L.get(m.lead_id); if (!dentro(m.inicio) || new Date(m.inicio) > ahora || /cancel|anul/i.test(m.estado || "") || !pasaFiltro(l ? l.proyecto_id : m.proyecto_id, proy)) return;
        if (com !== "todos" && m.responsable_id !== com) return; r.reuCal++; if (m.lead_id) r.tocados.add(m.lead_id); });
      /* Propuestas enviadas: las alternativas («Variante: grupo») cuentan una vez, por la más barata */
      const g = {};
      presupuestos.forEach(p => { if (!["enviado", "aceptado", "rechazado"].includes(p.estado) || !dentro(p.fecha)) return; const l = L.get(p.lead_id); if (!leadOk(l)) return; if (com !== "todos" && p.creado_por !== com && !delCom(l)) return;
        const k = grupoVariante(p), v = +p.subtotal || 0; if (!k) { r.pzN++; r.pzImp += v; } else { const kk = p.lead_id + "|" + k; g[kk] = g[kk] == null ? v : Math.min(g[kk], v); } });
      Object.values(g).forEach(v => { r.pzN++; r.pzImp += v; });
      /* Comisiones: por fecha de cobro (y en las mensuales, por cada cuota que cae en el periodo) */
      if (ctx.verComisiones) { const nCom = com === "todos" ? null : normEmp(nomPersona(com));
        ventas.forEach(v => { if (ventaAnulada(v) || !pasaFiltro(proyDeVenta(v), proy)) return; const n = devengos(v).filter(dentro).length; if (!n) return;
          const rep = reparto(v);
          if (!nCom) { r.comCDV += n * ((+v.com_cdv || 0) + rep.filter(p => esJavier(p.nombre)).reduce((s, p) => s + p.com, 0)); r.comEq += n * rep.filter(p => !esJavier(p.nombre)).reduce((s, p) => s + p.com, 0); }
          else r.comEq += n * rep.filter(p => { const x = normEmp(p.nombre); return x === nCom || x.split(" ")[0] === nCom.split(" ")[0]; }).reduce((s, p) => s + p.com, 0); }); }
      /* Conversión de los leads nuevos del periodo, según dónde están hoy */
      const idx = (e) => ETAPAS.indexOf(e), coh = leads.filter(l => leadOk(l) && delCom(l) && dentro(l.creado));
      const paso = (l) => l.etapa === GANADO ? 4 : (presupuestos.some(p => p.lead_id === l.id && p.estado !== "borrador") || [idx("Propuesta"), idx("Negociación")].includes(idx(l.etapa)) || l.etapa === PERDIDO) ? 3
        : ((idx(l.etapa) >= idx("Contactado") && idx(l.etapa) <= idx("Negociación")) || r.tocados.has(l.id)) ? 2 : 1;
      r.conv = [1, 2, 3, 4].map(n => coh.filter(l => paso(l) >= n).length);
      r.tocadosN = r.tocados.size; r.correos = r.c1 + r.c2 + r.c3 + r.cEst + r.cSinN; r.llamadas = r.llN + r.llE; r.reuniones = r.reuCal + r.reuReg;
      ["pzImp", "ganImp", "perImp", "comCDV", "comEq"].forEach(k => r[k] = r2(r[k]));
      return r;
    }
    /* Todo lo que hace falta para pintar o exportar un informe */
    function informe(per, desp, proy, com, hoy) {
      const rg = rango(per, desp, hoy), rgA = rango(per, desp + 1, hoy), r = calc(rg, proy, com), a = calc(rgA, proy, com);
      const porCom = perfiles.filter(p => p.activo).map(p => [p, calc(rg, proy, p.id)]).filter(([, x]) => x.tocadosN || x.nuevos || x.pzN || x.ganN || x.perN || x.comEq);
      const filtros = (proy === "todos" ? "Todos los proyectos" : proy.startsWith("cuenta:") ? proy.slice(7) : nomProy(proy)) + " · " + (com === "todos" ? "Toda la empresa" : nomPersona(com));
      /* Objetivos marcados para este periodo, proyecto y comercial (A5) */
      const ob = (ctx.objetivos || []).filter(o => o.periodo === per && String(o.inicio).slice(0, 10) === fechaISO(rg[0]) && o.proyecto === proy && o.comercial === com);
      const objDe = (k) => { const o = ob.find(x => x.indicador === k); return o ? +o.valor : null; };
      const filas = filasDe(r, a, com).map(f => { if (f.seccion) return f; const o = objDe(f.clave); return {...f, obj: o, cumpl: o ? Math.round(f.actual / o * 100) : null}; });
      return {per, desp, proy, com, rg, rgA, r, a, porCom, filtros, periodo: (PERIODOS.find(p => p[0] === per) || [, per])[1], filas, hayObj: filas.some(f => f.obj != null)};
    }
    return {calc, informe, nomPersona, nomProy, pasaFiltro};
  }

  /* Filas de la tabla principal: [clave, texto, estimado, es importe, solo empresa] o [sección] */
  const FILAS = [
    ["Actividad"], ["tocadosN", "Leads tocados"], ["nuevos", "Leads nuevos"], ["c1", "1.er correo (Contactado)"], ["c2", "2.º correo + catálogo (Info enviada)"], ["c3", "3.er correo (Seguimiento)"], ["cEst", "Correos (estimado a partir de notas)", 1],
    ["llN", "Llamadas a clientes nuevos"], ["llE", "Llamadas a clientes existentes"], ["llEst", "· de ellas, estimadas a partir de notas", 1], ["reuniones", "Reuniones / visitas"], ["wa", "WhatsApp enviados"],
    ["Resultados"], ["pzN", "Propuestas enviadas"], ["pzImp", "Importe de propuestas (sin IVA)", 0, 1], ["ganN", "Cierres ganados"], ["ganImp", "Importe ganado", 0, 1], ["perN", "Cierres perdidos"], ["perImp", "Importe perdido", 0, 1],
    ["descNC", "Pasados a llamadas en frío (3 correos sin respuesta)"], ["descNCDef", "Descartados definitivos (correo + 3 llamadas)"], ["descOtros", "Otros descartes"], ["comCDV", "Comisión CDV by JCerezo", 0, 1, 1], ["comEq", "Comisiones del equipo", 0, 1]];
  const variacion = (a, b) => b ? Math.round((a - b) / b * 100) : (a ? null : 0);
  function filasDe(r, a, com) {
    return FILAS.filter(f => !(f[4] && com !== "todos")).map(f => f.length === 1 ? {seccion: f[0]} : {clave: f[0], texto: f[1], est: !!f[2], eur: !!f[3], actual: r[f[0]], anterior: a[f[0]], var: variacion(r[f[0]], a[f[0]])});
  }
  const txtVar = (v) => v == null ? "nuevo" : (v > 0 ? "+" : "") + v + " %";
  const NOTA_PIE = "Correos contados por los cambios de etapa (Contactado, Info enviada, Seguimiento) y los botones del CRM; las notas que hablan de correos o llamadas se cuentan como estimadas. Ganados y perdidos por la fecha del cambio de etapa.";

  /* ===== Excel con formato de CDV by JCerezo (ExcelJS) ===== */
  async function excel(ExcelJS, inf, logoPng) {
    const wb = new ExcelJS.Workbook(); wb.creator = "CDV by JCerezo"; wb.created = new Date();
    const logo = logoPng ? wb.addImage({buffer: logoPng, extension: "png"}) : null;
    const fondo = (c) => ({type: "pattern", pattern: "solid", fgColor: {argb: "FF" + c}});
    const borde = {bottom: {style: "thin", color: {argb: "FFDDDDDD"}}};
    const cabecera = (ws, titulo, ncol) => {
      ws.views = [{showGridLines: false}];
      for (let i = 1; i <= 4; i++) { ws.getRow(i).height = i === 1 ? 30 : 18; for (let c = 1; c <= ncol; c++) ws.getRow(i).getCell(c).fill = fondo(NEGRO); }
      if (logo != null) ws.addImage(logo, {tl: {col: 0.15, row: 0.15}, ext: {width: 52, height: 60}});
      ws.getCell("B1").value = titulo; ws.getCell("B1").font = {name: "Calibri", size: 16, bold: true, color: {argb: "FF" + ORO2}};
      ws.getCell("B2").value = "CDV by JCerezo · " + inf.periodo + " " + nomRango(inf.rg); ws.getCell("B2").font = {name: "Calibri", size: 11, color: {argb: "FFFFFFFF"}};
      ws.getCell("B3").value = inf.filtros + " · comparado con " + nomRango(inf.rgA) + " · importes sin IVA"; ws.getCell("B3").font = {name: "Calibri", size: 9, color: {argb: "FFBBBBBB"}};
      return 6;
    };
    const filaTitulos = (ws, n, titulos) => { const row = ws.getRow(n); titulos.forEach((t, i) => { const c = row.getCell(i + 1); c.value = t; c.font = {name: "Calibri", bold: true, color: {argb: "FF" + NEGRO}}; c.fill = fondo(ORO); c.alignment = {vertical: "middle", horizontal: i ? "center" : "left", wrapText: true}; }); row.height = 22; };
    const fmtEur = '#,##0.00 "€"';

    const nc = inf.hayObj ? 7 : 5;
    const ws = wb.addWorksheet("Resumen"); ws.columns = [{width: 10}, {width: 46}, {width: 16}, {width: 16}, {width: 12}, {width: 14}, {width: 12}].slice(0, nc);
    let n = cabecera(ws, "Informe de actividad comercial", nc);
    const conv = ["Leads nuevos", "Contactados", "Con propuesta", "Ganados"];
    filaTitulos(ws, n, ["", "Embudo de los leads nuevos del periodo", "Leads", "% del paso anterior", ""]); n++;
    conv.forEach((t, i) => { const row = ws.getRow(n++); row.getCell(2).value = t; row.getCell(3).value = inf.r.conv[i]; row.getCell(4).value = i && inf.r.conv[i - 1] ? inf.r.conv[i] / inf.r.conv[i - 1] : null; row.getCell(4).numFmt = "0%"; [2, 3, 4].forEach(c => row.getCell(c).border = borde); });
    n++; filaTitulos(ws, n, ["", "Indicador", "Este periodo", "Anterior", "Variación"].concat(inf.hayObj ? ["Objetivo", "% cumplido"] : [])); n++;
    inf.filas.forEach(f => {
      const row = ws.getRow(n++);
      if (f.seccion) { row.getCell(2).value = f.seccion; row.getCell(2).font = {bold: true, color: {argb: "FF" + ORO}, size: 12}; return; }
      row.getCell(2).value = f.texto; row.getCell(3).value = f.actual; row.getCell(4).value = f.anterior; row.getCell(5).value = txtVar(f.var);
      if (f.eur) { row.getCell(3).numFmt = fmtEur; row.getCell(4).numFmt = fmtEur; }
      row.getCell(3).font = {bold: true}; if (f.est) row.getCell(2).font = {italic: true, color: {argb: "FF777777"}};
      row.getCell(5).font = {color: {argb: f.var == null || f.var > 0 ? "FF2E7D32" : f.var < 0 ? "FFC62828" : "FF777777"}};
      if (inf.hayObj) { row.getCell(6).value = f.obj; if (f.eur && f.obj != null) row.getCell(6).numFmt = fmtEur; row.getCell(7).value = f.cumpl != null ? f.cumpl / 100 : null; row.getCell(7).numFmt = "0%";
        if (f.cumpl != null) row.getCell(7).font = {bold: true, color: {argb: f.cumpl >= 100 ? "FF2E7D32" : f.cumpl >= 70 ? "FFB26A00" : "FFC62828"}}; }
      [3, 4, 5, 6, 7].slice(0, nc - 2).forEach(c => row.getCell(c).alignment = {horizontal: "right"}); [2, 3, 4, 5, 6, 7].slice(0, nc - 1).forEach(c => row.getCell(c).border = borde);
    });
    const res = Object.entries(inf.r.llRes).map(([k, x]) => k + ": " + x).join(" · "), mot = Object.entries(inf.r.perMot).map(([k, x]) => k + ": " + x).join(" · ");
    n++; if (res) ws.getRow(n++).getCell(2).value = "Resultado de las llamadas: " + res; if (mot) ws.getRow(n++).getCell(2).value = "Motivos de pérdida: " + mot;
    if (!inf.hayObj) ws.getRow(n++).getCell(2).value = "Sin objetivos marcados para este periodo (se marcan en el CRM, pantalla Informe → 🎯 Objetivos).";
    const pie = ws.getRow(n + 1).getCell(2); pie.value = NOTA_PIE; pie.font = {size: 8, italic: true, color: {argb: "FF777777"}};

    const tabla = (nombre, titulos, anchos, datos, eurCols) => {
      const w = wb.addWorksheet(nombre); w.columns = anchos.map(x => ({width: x})); let k = cabecera(w, nombre, titulos.length); filaTitulos(w, k, titulos); k++;
      if (!datos.length) w.getRow(k).getCell(1).value = "Sin datos en este periodo";
      datos.forEach(d => { const row = w.getRow(k++); d.forEach((v, i) => { const c = row.getCell(i + 1); c.value = v; c.border = borde; if ((eurCols || []).includes(i)) c.numFmt = fmtEur; c.alignment = {vertical: "top", wrapText: typeof v === "string" && v.length > 40}; }); });
      w.autoFilter = {from: {row: 6, column: 1}, to: {row: 6, column: titulos.length}};
    };
    tabla("Por comercial", ["Comercial", "Leads tocados", "Leads nuevos", "1.er correo", "2.º correo", "3.er correo", "Correos estim.", "Llamadas nuevos", "Llamadas existentes", "Reuniones", "Propuestas", "Importe propuestas", "Ganados", "Importe ganado", "Perdidos", "Comisiones"],
      [22, 9, 9, 9, 9, 9, 9, 10, 10, 9, 10, 14, 9, 14, 9, 13],
      inf.porCom.map(([p, x]) => [p.nombre, x.tocadosN, x.nuevos, x.c1, x.c2, x.c3, x.cEst, x.llN, x.llE, x.reuniones, x.pzN, x.pzImp, x.ganN, x.ganImp, x.perN, x.comEq]), [11, 13, 15]);
    tabla("Ganados", ["Cliente", "Fecha", "Importe"], [40, 12, 16], inf.r.ganados.map(([l, imp, f]) => [l.empresa, fDMA(f), imp]), [2]);
    tabla("Perdidos", ["Cliente", "Fecha", "Importe", "Motivo"], [40, 12, 16, 40], inf.r.perdidos.map(([l, imp, m, f]) => [l.empresa, fDMA(f), imp, m]), [2]);
    tabla("Notas estimadas", ["Contado como", "Cliente", "Fecha", "Nota"], [14, 32, 12, 90], inf.r.notasEst.map(([t, l, a]) => [t, l.empresa, fDMA(a.fecha), String(a.texto || "")]));
    return await wb.xlsx.writeBuffer();
  }

  /* ===== PDF con formato de CDV by JCerezo (pdf-lib) ===== */
  /* Las fuentes estándar solo llevan el juego WinAnsi: se cambian las flechas y se quitan los emojis */
  const winAnsi = (t) => String(t == null ? "" : t).replace(/→/g, "->").replace(/[^\x20-\x7E\xA0-\xFF€–—…‘’“”•]/g, "");
  async function pdf(PDFLib, inf, logoPng) {
    const {PDFDocument, StandardFonts, rgb} = PDFLib;
    const col = (h) => rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255);
    const doc = await PDFDocument.create(); doc.setTitle("Informe de actividad comercial · CDV by JCerezo"); doc.setAuthor("CDV by JCerezo");
    const f = await doc.embedFont(StandardFonts.Helvetica), fb = await doc.embedFont(StandardFonts.HelveticaBold), fi = await doc.embedFont(StandardFonts.HelveticaOblique);
    const logo = logoPng ? await doc.embedPng(logoPng) : null;
    const W = 595.28, H = 841.89, M = 40; let pg, y, npag = 0;
    const texto = (t, x, yy, o) => { o = o || {}; const fu = o.font || f, s = o.size || 9.5; let tx = winAnsi(t); if (o.max) while (tx.length > 3 && fu.widthOfTextAtSize(tx, s) > o.max) tx = tx.slice(0, -2) + "…"; const w = fu.widthOfTextAtSize(tx, s); pg.drawText(tx, {x: o.der ? x - w : x, y: yy, size: s, font: fu, color: o.color || col("1D1D1B")}); };
    const nueva = () => {
      pg = doc.addPage([W, H]); npag++;
      pg.drawRectangle({x: 0, y: H - 92, width: W, height: 92, color: col(NEGRO)});
      pg.drawRectangle({x: 0, y: H - 95, width: W, height: 3, color: col(ORO)});
      if (logo) pg.drawImage(logo, {x: M, y: H - 84, width: 66, height: 76});
      texto("Informe de actividad comercial", M + 82, H - 40, {font: fb, size: 18, color: col(ORO2)});
      texto("CDV by JCerezo · " + inf.periodo + " " + nomRango(inf.rg), M + 82, H - 58, {size: 10.5, color: rgb(1, 1, 1)});
      texto(inf.filtros + " · comparado con " + nomRango(inf.rgA) + " · importes sin IVA", M + 82, H - 74, {size: 8.5, color: col("BBBBBB")});
      pg.drawLine({start: {x: M, y: 34}, end: {x: W - M, y: 34}, thickness: 0.6, color: col(ORO)});
      texto("CDV by JCerezo · www.cdvbyjcerezo.com · javier@cdvbyjcerezo.com", M, 22, {size: 7.5, color: col("777777")});
      texto("Página " + npag, W - M, 22, {size: 7.5, color: col("777777"), der: true});
      y = H - 120;
    };
    const sitio = (h) => { if (y - h < 50) nueva(); };
    const titulo = (t) => { sitio(30); y -= 6; texto(t, M, y, {font: fb, size: 12, color: col(ORO)}); y -= 8; pg.drawLine({start: {x: M, y}, end: {x: W - M, y}, thickness: 0.8, color: col(ORO)}); y -= 14; };
    nueva();
    /* Embudo */
    titulo("Embudo de los leads nuevos del periodo");
    const conv = ["Leads nuevos", "Contactados", "Con propuesta", "Ganados"], cw = (W - 2 * M - 30) / 4;
    conv.forEach((t, i) => { const x = M + i * (cw + 10); pg.drawRectangle({x, y: y - 42, width: cw, height: 50, color: col("F5F3EC"), borderColor: col(ORO), borderWidth: 0.6});
      texto(t, x + 8, y - 4, {size: 8, color: col("555555")}); texto(String(inf.r.conv[i]), x + 8, y - 24, {font: fb, size: 16});
      texto(i ? (inf.r.conv[i - 1] ? Math.round(inf.r.conv[i] / inf.r.conv[i - 1] * 100) + " % del paso anterior" : "—") : "del periodo", x + 8, y - 36, {size: 7, color: col("777777")}); });
    y -= 62;
    /* Indicadores */
    const cx = inf.hayObj ? [M + 6, W - M - 250, W - M - 185, W - M - 130, W - M - 65, W - M - 6] : [M + 6, W - M - 190, W - M - 95, W - M - 6];
    const cabTabla = (cols) => { sitio(40); pg.drawRectangle({x: M, y: y - 6, width: W - 2 * M, height: 18, color: col(ORO)}); cols.forEach(([t, x, der]) => texto(t, x, y, {font: fb, size: 8.5, color: col(NEGRO), der})); y -= 18; };
    titulo("Indicadores");
    cabTabla(inf.hayObj ? [["Indicador", cx[0]], ["Este periodo", cx[1], 1], ["Objetivo", cx[2], 1], ["% cumplido", cx[3], 1], ["Anterior", cx[4], 1], ["Variación", cx[5], 1]]
      : [["Indicador", cx[0]], ["Este periodo", cx[1], 1], ["Anterior", cx[2], 1], ["Variación", cx[3], 1]]);
    inf.filas.forEach(fl => {
      if (fl.seccion) { sitio(30); y -= 4; texto(fl.seccion, cx[0], y, {font: fb, size: 10, color: col(ORO)}); y -= 15; return; }
      sitio(16); const v = (x) => fl.eur ? eur(x) : String(x);
      texto(fl.texto, cx[0], y, {font: fl.est ? fi : f, size: 9, color: fl.est ? col("777777") : undefined, max: cx[1] - cx[0] - 70});
      const colVar = fl.var == null || fl.var > 0 ? col("2E7D32") : fl.var < 0 ? col("C62828") : col("777777");
      texto(v(fl.actual), cx[1], y, {font: fb, der: 1});
      if (inf.hayObj) { texto(fl.obj != null ? v(fl.obj) : "—", cx[2], y, {der: 1, color: col("555555")}); texto(fl.cumpl != null ? fl.cumpl + " %" : "—", cx[3], y, {der: 1, font: fb, color: fl.cumpl == null ? col("777777") : fl.cumpl >= 100 ? col("2E7D32") : fl.cumpl >= 70 ? col("B26A00") : col("C62828")});
        texto(v(fl.anterior), cx[4], y, {der: 1, color: col("555555")}); texto(txtVar(fl.var), cx[5], y, {der: 1, size: 8.5, color: colVar}); }
      else { texto(v(fl.anterior), cx[2], y, {der: 1, color: col("555555")}); texto(txtVar(fl.var), cx[3], y, {der: 1, size: 8.5, color: colVar}); }
      y -= 5; pg.drawLine({start: {x: M, y}, end: {x: W - M, y}, thickness: 0.4, color: col("DDDDDD")}); y -= 10;
    });
    const res = Object.entries(inf.r.llRes).map(([k, x]) => k + ": " + x).join(" · "), mot = Object.entries(inf.r.perMot).map(([k, x]) => k + ": " + x).join(" · ");
    y -= 4; if (res) { sitio(14); texto("Resultado de las llamadas: " + res, M, y, {size: 8.5, max: W - 2 * M}); y -= 13; } if (mot) { sitio(14); texto("Motivos de pérdida: " + mot, M, y, {size: 8.5, max: W - 2 * M}); y -= 13; }
    /* Por comercial */
    if (inf.com === "todos" && inf.porCom.length) {
      titulo("Por comercial");
      const xs = [M + 6, M + 190, M + 240, M + 290, M + 340, M + 390, M + 445, W - M - 6];
      cabTabla([["Comercial", xs[0]], ["Tocados", xs[1], 1], ["Nuevos", xs[2], 1], ["Correos", xs[3], 1], ["Llamadas", xs[4], 1], ["Reuniones", xs[5], 1], ["Propuestas", xs[6], 1], ["Ganado", xs[7], 1]]);
      inf.porCom.forEach(([p, x]) => { sitio(16); texto(p.nombre, xs[0], y, {max: 170}); [x.tocadosN, x.nuevos, x.correos, x.llamadas, x.reuniones, x.pzN].forEach((v, i) => texto(String(v), xs[i + 1], y, {der: 1}));
        texto(x.ganN + " · " + eur(x.ganImp), xs[7], y, {der: 1, font: fb}); y -= 5; pg.drawLine({start: {x: M, y}, end: {x: W - M, y}, thickness: 0.4, color: col("DDDDDD")}); y -= 10; });
    }
    /* Ganados y perdidos */
    const lista = (t, filas) => { if (!filas.length) return; titulo(t); filas.forEach(fl => { sitio(14); texto(fl[0], M + 6, y, {max: 300}); texto(fl[1], M + 330, y, {size: 8.5, color: col("555555")}); texto(fl[2], W - M - 6, y, {der: 1, font: fb}); if (fl[3]) { y -= 11; texto(fl[3], M + 14, y, {size: 7.5, color: col("777777"), max: W - 2 * M - 20}); } y -= 14; }); };
    lista("Cierres ganados", inf.r.ganados.map(([l, imp, fe]) => [l.empresa, fDMA(fe), eur(imp)]));
    lista("Cierres perdidos", inf.r.perdidos.map(([l, imp, m, fe]) => [l.empresa, fDMA(fe), eur(imp), "Motivo: " + m]));
    sitio(30); y -= 8; if (!inf.hayObj) { texto("Sin objetivos marcados para este periodo (CRM, pantalla Informe -> Objetivos).", M, y, {size: 8, color: col("777777")}); y -= 12; }
    texto(NOTA_PIE, M, y, {size: 7, font: fi, color: col("777777"), max: W - 2 * M});
    return await doc.save();
  }

  /* Resumen en HTML para el cuerpo del correo */
  function htmlCorreo(inf, urlLogo) {
    const fila = (fl) => fl.seccion ? `<tr><td colspan="3" style="padding:12px 0 4px;color:#${ORO};font-weight:bold">${fl.seccion}</td></tr>` :
      `<tr><td style="padding:4px 0;border-bottom:1px solid #eee;${fl.est ? "color:#777;font-style:italic" : ""}">${fl.texto}</td><td style="text-align:right;border-bottom:1px solid #eee;font-weight:bold">${fl.eur ? eur(fl.actual) : fl.actual}${fl.obj != null ? `<br><small style="font-weight:normal;color:${fl.cumpl >= 100 ? "#2E7D32" : fl.cumpl >= 70 ? "#B26A00" : "#C62828"}">${fl.cumpl} % de ${fl.eur ? eur(fl.obj) : fl.obj}</small>` : ""}</td><td style="text-align:right;border-bottom:1px solid #eee;color:${fl.var == null || fl.var > 0 ? "#2E7D32" : fl.var < 0 ? "#C62828" : "#777"};font-size:12px">${txtVar(fl.var)}</td></tr>`;
    return `<div style="font-family:Calibri,Arial,sans-serif;max-width:620px;color:#1d1d1b">
      <div style="background:#${NEGRO};padding:14px 18px;border-bottom:3px solid #${ORO}">${urlLogo ? `<img src="${urlLogo}" alt="CDV by JCerezo" height="64" style="vertical-align:middle;margin-right:14px">` : ""}<span style="color:#${ORO2};font-size:20px;font-weight:bold;vertical-align:middle">Informe semanal de actividad comercial</span></div>
      <p style="margin:14px 0 4px">${inf.periodo} ${nomRango(inf.rg)} · ${inf.filtros}<br><small style="color:#777">Comparado con ${nomRango(inf.rgA)} · importes sin IVA</small></p>
      <p>Embudo de los leads nuevos: <b>${inf.r.conv.join(" → ")}</b> <small style="color:#777">(nuevos → contactados → con propuesta → ganados)</small></p>
      <table style="width:100%;border-collapse:collapse;font-size:14px">${inf.filas.map(fila).join("")}</table>
      <p style="margin-top:16px">Adjuntos: el informe en <b>Excel</b> (para modificarlo) y en <b>PDF</b>. Revisa los datos y marca los objetivos de la semana.</p>
      <p style="font-size:11px;color:#777">${NOTA_PIE}</p></div>`;
  }

  /* Indicadores a los que se les puede poner objetivo */
  const OBJETIVOS = [["tocadosN", "Leads tocados"], ["nuevos", "Leads nuevos"], ["c1", "1.er correo (Contactado)"], ["c2", "2.º correo + catálogo (Info enviada)"], ["c3", "3.er correo (Seguimiento)"],
    ["llN", "Llamadas a clientes nuevos"], ["llE", "Llamadas a clientes existentes"], ["reuniones", "Reuniones / visitas"], ["pzN", "Propuestas enviadas"], ["pzImp", "Importe de propuestas (€)", 1], ["ganN", "Cierres ganados"], ["ganImp", "Importe ganado (€)", 1]];
  raiz.InformeCDV = {OBJETIVOS, fechaISO, crear, rango, nomRango, excel, pdf, htmlCorreo, PERIODOS, MOT_NC_CORREO, MOT_NC_TOTAL, fDMA, eur};
})(typeof globalThis !== "undefined" ? globalThis : window);


const InformeCDV = (globalThis as any).InformeCDV;
const ORIGENES = ["https://agenda.cdvbyjcerezo.com"];
const URL_LOGO = "https://agenda.cdvbyjcerezo.com/crm/img/logo-cdv.png";
const cors = (origen: string | null) => ({
  "Access-Control-Allow-Origin": origen && ORIGENES.includes(origen) ? origen : ORIGENES[0],
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});

Deno.serve(async (req) => {
  const h = cors(req.headers.get("origin"));
  const json = (cuerpo: unknown, estado = 200) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { ...h, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  if (req.method !== "POST") return json({ ok: false, error: "Método no permitido" }, 405);
  try {
    // Quién llama: pg_cron (con la clave secreta) o el director con su sesión
    const secreto = Deno.env.get("INFORME_CRON_SECRET") || "";
    const esCron = !!secreto && req.headers.get("x-cron-secret") === secreto;
    if (!esCron) {
      const sbU = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
      const { data: esDir, error } = await sbU.rpc("crm_es_director");
      if (error || esDir !== true) return json({ ok: false, error: "Solo el director puede enviar el informe" }, 403);
    }
    const b = await req.json().catch(() => ({}));
    const per = ["semana", "quincena", "mes", "trimestre", "semestre", "anio"].includes(b?.per) ? b.per : "semana";
    const desp = Number.isInteger(b?.desp) && b.desp >= 0 && b.desp < 200 ? b.desp : (esCron ? 1 : 0);   // el lunes: la semana anterior
    const proy = typeof b?.proy === "string" && b.proy.length < 80 ? b.proy : "todos";
    const com = typeof b?.com === "string" && b.com.length < 80 ? b.com : "todos";

    // Datos (con la clave de servicio: la función ya ha comprobado quién llama)
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const todo = async (tabla: string, orden: string) => { let out: any[] = [], i = 0; for (;;) { const { data, error } = await sb.from(tabla).select("*").order(orden).range(i, i + 999); if (error) throw new Error(tabla + ": " + error.message); out = out.concat(data || []); if (!data || data.length < 1000) break; i += 1000; } return out; };
    const [leads, compras, presupuestos, ventas, act, reu, proyectos, perfiles, productos] = await Promise.all([
      todo("crm_leads", "id"), todo("crm_compras", "id"), todo("crm_presupuestos", "id"), todo("ventas", "id"), todo("crm_actividad", "fecha"),
      todo("crm_reuniones", "inicio"), todo("crm_proyectos", "id"), todo("crm_perfiles", "creado"), todo("crm_productos", "orden")]);
    // Objetivos (A5): si la tabla aún no existe, el informe sale sin ellos
    const ob = await sb.from("crm_objetivos").select("*"); const objetivos = ob.error ? [] : (ob.data || []);
    // Fechas en hora de Madrid
    const hoy = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Madrid" }));
    const inf = InformeCDV.crear({ leads, compras, presupuestos, ventas, act, reu, proyectos, perfiles, productos, verComisiones: true, objetivos }).informe(per, desp, proy, com, hoy);

    const logo = new Uint8Array(await (await fetch(URL_LOGO)).arrayBuffer());
    const xlsx = new Uint8Array(await InformeCDV.excel(ExcelJS, inf, logo));
    const pdf = await InformeCDV.pdf(PDFLib, inf, logo);
    const nom = `Informe comercial ${inf.periodo} ${InformeCDV.nomRango(inf.rg).replace(/\//g, "-").replace(" – ", " a ")}`;

    const usuario = Deno.env.get("INFORME_SMTP_USER") || Deno.env.get("SMTP_USER") || "javier@induvec.com";
    const pass = Deno.env.get("INFORME_SMTP_PASS") || Deno.env.get("SMTP_PASS");
    const para = Deno.env.get("INFORME_PARA") || "javier@cdvbyjcerezo.com";
    const t = nodemailer.createTransport({ host: Deno.env.get("SMTP_HOST") || "smtp.ionos.es", port: 465, secure: true, auth: { user: usuario, pass } });
    const info = await t.sendMail({
      from: `"CRM · CDV by JCerezo" <${usuario}>`, to: para, subject: `${nom} · CDV by JCerezo`, date: new Date(),
      html: InformeCDV.htmlCorreo(inf, URL_LOGO),
      text: `${nom}\n${inf.filtros}\nAdjuntos: Excel y PDF.`,
      attachments: [
        { filename: nom + ".xlsx", content: xlsx, contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
        { filename: nom + ".pdf", content: pdf, contentType: "application/pdf" },
      ],
    });
    return json({ ok: true, id: info.messageId, para, periodo: InformeCDV.nomRango(inf.rg) });
  } catch (e) {
    return json({ ok: false, error: String((e as Error)?.message || e).slice(0, 300) }, 500);
  }
});
