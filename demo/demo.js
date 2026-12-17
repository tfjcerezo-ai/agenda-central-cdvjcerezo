/* =====================================================================
   DEMO del CRM de CDV by JCerezo
   Simula Supabase dentro del navegador: no hay base de datos, no sale
   ninguna petición a Supabase y no se toca ningún dato real.
   - Los datos (ficticios) están en /demo/datos.js y se guardan solo en
     esta pestaña (sessionStorage). «Reiniciar» los devuelve al inicio.
   - localStorage queda aislado para no pisar la sesión real de nadie.
   Se carga solo cuando sessionStorage.cdv_demo está puesto (desde /demo/).
   ===================================================================== */
(function () {
  "use strict";
  const SS = window.sessionStorage;
  const ROL = SS.getItem("cdv_demo");
  if (!ROL) return;
  window.CDV_DEMO = true;
  const SB_HOST = "ommgkliegjhmwstitsrr.supabase.co";

  /* ---------- 1. localStorage aislado (en memoria + esta pestaña) ---------- */
  const LS_KEY = "demo:ls";
  let ls = {};
  try { ls = JSON.parse(SS.getItem(LS_KEY) || "{}"); } catch (e) { ls = {}; }
  const guardaLS = () => { try { SS.setItem(LS_KEY, JSON.stringify(ls)); } catch (e) {} };
  const real = window.localStorage;
  const P = Storage.prototype, oGet = P.getItem, oSet = P.setItem, oRem = P.removeItem, oKey = P.key, oClr = P.clear;
  const lenDesc = Object.getOwnPropertyDescriptor(P, "length");
  P.getItem = function (k) { return this === real ? (k in ls ? ls[k] : null) : oGet.call(this, k); };
  P.setItem = function (k, v) { if (this === real) { ls[k] = String(v); guardaLS(); } else oSet.call(this, k, v); };
  P.removeItem = function (k) { if (this === real) { delete ls[k]; guardaLS(); } else oRem.call(this, k); };
  P.key = function (i) { return this === real ? (Object.keys(ls)[i] ?? null) : oKey.call(this, i); };
  P.clear = function () { if (this === real) { ls = {}; guardaLS(); } else oClr.call(this); };
  if (lenDesc && lenDesc.get) Object.defineProperty(P, "length", {configurable: true, get() { return this === real ? Object.keys(ls).length : lenDesc.get.call(this); }});

  /* ---------- 2. Usuarios ficticios y sesión ---------- */
  const USUARIOS = {
    director: {id: "d0000001-0000-4000-8000-000000000001", nombre: "Laura Martín", email: "laura.martin@empresademo.ejemplo", rol: "director"},
    closer: {id: "d0000002-0000-4000-8000-000000000002", nombre: "Carlos Ruiz", email: "carlos.ruiz@empresademo.ejemplo", rol: "closer"},
    setter: {id: "d0000004-0000-4000-8000-000000000004", nombre: "Pablo Díaz", email: "pablo.diaz@empresademo.ejemplo", rol: "setter"},
  };
  const yo = USUARIOS[ROL] || USUARIOS.director;
  const usuarioAuth = {id: yo.id, aud: "authenticated", role: "authenticated", email: yo.email, app_metadata: {provider: "email"}, user_metadata: {nombre: yo.nombre}, created_at: "2026-01-08T09:00:00Z"};
  const sesion = () => ({access_token: "demo." + yo.id, refresh_token: "demo-refresh", token_type: "bearer", expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, user: usuarioAuth});
  ls["sb-ommgkliegjhmwstitsrr-auth-token"] = JSON.stringify(sesion()); guardaLS();

  /* ---------- 3. Base de datos en memoria ---------- */
  const DB_KEY = "demo:db";
  let db;
  try { db = JSON.parse(SS.getItem(DB_KEY) || "null"); } catch (e) { db = null; }
  const nuevo = !db;
  if (nuevo) db = window.CDV_DEMO_DATOS();
  const guardaDB = () => { try { SS.setItem(DB_KEY, JSON.stringify(db)); } catch (e) {} };
  const tabla = (t) => (db[t] = db[t] || []);
  const ID_TEXTO = new Set(["crm_proyectos", "crm_catalogo", "crm_catalogo_neta", "crm_productos", "crm_perfiles"]);
  const r2 = (n) => Math.round((+n || 0) * 100) / 100;
  function completar(t, f) {
    const ahora = new Date().toISOString();
    if (f.id == null && !ID_TEXTO.has(t) && t !== "crm_miembros") f.id = Math.max(0, ...tabla(t).map(x => +x.id || 0)) + 1;
    if (["crm_leads", "crm_compras", "crm_documentos", "crm_presupuestos", "crm_reuniones", "gastos", "gastos_recurrentes", "impuestos", "facturas", "crm_perfiles"].includes(t) && !f.creado) f.creado = ahora;
    if (["crm_leads", "crm_presupuestos", "crm_objetivos", "crm_plantillas"].includes(t)) f.actualizado = f.actualizado || ahora;
    if (t === "crm_actividad" && !f.fecha) f.fecha = ahora;
    if (t === "crm_leads") { f.etapa = f.etapa || "Nuevo"; f.prioridad = f.prioridad || "media"; f.extra = f.extra || {}; f.productos = f.productos || []; f.entregas = f.entregas || []; f.valor = f.valor ?? 0; }
    if (t === "crm_compras") { f.fecha = f.fecha || ahora.slice(0, 10); f.estado = f.estado || "pedido"; f.creado_por = f.creado_por || yo.id; }
    if (t === "crm_presupuestos") { f.estado = f.estado || "borrador"; f.lineas = f.lineas || []; f.fecha = f.fecha || ahora.slice(0, 10); f.creado_por = f.creado_por || yo.id; }
    if (t === "crm_reuniones") { f.tipo = f.tipo || "reunion"; f.estado = f.estado || "programada"; }
    if (t === "facturas") { f.venta_ids = f.venta_ids || []; f.estado = f.estado || "emitida"; }
    if (t === "facturas" || t === "gastos") {
      f.irpf_pct = f.irpf_pct ?? (t === "facturas" ? 7 : 0); f.iva_pct = f.iva_pct ?? 21;
      f.iva = r2(f.base * f.iva_pct / 100); f.irpf = r2(f.base * f.irpf_pct / 100); f.total = r2(+f.base + f.iva - f.irpf);
      if (t === "gastos") { f.estado = f.estado || "pagado"; f.deducible_pct = f.deducible_pct ?? 100; f.gasto_pct = f.gasto_pct ?? 100; f.categoria = f.categoria || "Otros"; }
    }
    return f;
  }

  if (nuevo) { ["facturas", "gastos"].forEach(t => tabla(t).forEach(r => completar(t, r))); guardaDB(); }

  /* ---------- 4. Intérprete de consultas tipo PostgREST ---------- */
  const valor = (v) => v === "null" ? null : v === "true" ? true : v === "false" ? false : v;
  const igual = (a, b) => a == null ? b === null : String(a) === String(b);
  const listaIn = (s) => (s.match(/^\((.*)\)$/) || [, ""])[1].split(",").map(x => x.trim().replace(/^"(.*)"$/, "$1"));
  function cumple(row, col, expr) {
    if (col === "or" || col === "and") return true; // no se usan en el CRM
    const m = expr.match(/^(not\.)?([a-z]+)\.(.*)$/s); if (!m) return true;
    const [, neg, op, raw] = m; const v = row[col]; let ok;
    switch (op) {
      case "eq": ok = igual(v, valor(raw)); break;
      case "neq": ok = !igual(v, valor(raw)); break;
      case "gt": ok = v != null && v > raw; break;
      case "gte": ok = v != null && String(v) >= raw; break;
      case "lt": ok = v != null && String(v) < raw; break;
      case "lte": ok = v != null && String(v) <= raw; break;
      case "is": ok = raw === "null" ? v == null : igual(v, valor(raw)); break;
      case "in": ok = listaIn(raw).some(x => igual(v, x)); break;
      case "ilike": case "like": { const re = new RegExp("^" + raw.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/[*%]/g, ".*") + "$", op === "ilike" ? "i" : ""); ok = re.test(String(v ?? "")); break; }
      case "cs": { const want = raw.replace(/^[{[]|[}\]]$/g, "").split(",").map(x => x.trim().replace(/^"(.*)"$/, "$1")).filter(Boolean); const have = Array.isArray(v) ? v.map(String) : []; ok = want.every(x => have.includes(x)); break; }
      default: ok = true;
    }
    return neg ? !ok : ok;
  }
  const RESERVADOS = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);
  function filtrar(filas, qp) {
    const filtros = [...qp.entries()].filter(([k]) => !RESERVADOS.has(k));
    return filas.filter(r => filtros.every(([k, v]) => cumple(r, k, v)));
  }
  function ordenar(filas, order) {
    if (!order) return filas;
    const claves = order.split(",").map(s => { const [c, dir, nul] = s.split("."); return {c, desc: dir === "desc", nf: nul === "nullsfirst"}; });
    return filas.slice().sort((a, b) => {
      for (const {c, desc, nf} of claves) {
        const x = a[c], y = b[c];
        if (x == null && y == null) continue;
        if (x == null) return nf ? -1 : 1; if (y == null) return nf ? 1 : -1;
        const n = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "es", {numeric: true});
        if (n) return desc ? -n : n;
      }
      return 0;
    });
  }
  function proyectar(t, filas, select) {
    if (!select || select === "*") return filas.map(r => ({...r}));
    const partes = []; let prof = 0, act = "";
    for (const ch of select) { if (ch === "(") prof++; if (ch === ")") prof--; if (ch === "," && !prof) { partes.push(act); act = ""; } else act += ch; }
    if (act) partes.push(act);
    return filas.map(r => {
      const o = {};
      for (let p of partes) {
        p = p.trim();
        const emb = p.match(/^([a-z_]+)\((.*)\)$/);
        if (emb) { const rel = emb[1], fk = rel.replace(/^crm_/, "").replace(/s$/, "") + "_id"; const hijo = tabla(rel).find(x => igual(x.id, r[fk])); o[rel] = hijo ? proyectar(rel, [hijo], emb[2])[0] : null; }
        else if (p === "*") Object.assign(o, r);
        else { const [alias, col] = p.includes(":") ? p.split(":") : [p, p]; o[alias] = r[col]; }
      }
      return o;
    });
  }
  // Lo que ve cada papel (en la base real lo decide la seguridad de Supabase)
  function visibles(t) {
    const filas = tabla(t);
    if (yo.rol === "director") return filas;
    const misProy = tabla("crm_miembros").filter(m => m.perfil_id === yo.id).map(m => m.proyecto_id);
    if (["ventas", "gastos", "gastos_recurrentes", "impuestos", "facturas", "crm_catalogo_neta", "crm_pedidos_web", "crm_objetivos", "crm_proveedores", "crm_proveedores_contactos", "crm_proveedores_asuntos"].includes(t)) return [];
    if (t === "crm_leads") return filas.filter(l => misProy.includes(l.proyecto_id) && (yo.rol !== "setter" || l.setter_id === yo.id || !l.setter_id));
    if (t === "crm_perfiles") return filas.filter(p => p.id === yo.id);
    if (["crm_actividad", "crm_compras", "crm_presupuestos", "crm_documentos"].includes(t)) { const ids = new Set(visibles("crm_leads").map(l => l.id)); return filas.filter(x => ids.has(x.lead_id)); }
    return filas;
  }

  /* ---------- 5. Respuestas ---------- */
  const json = (cuerpo, estado = 200, cab = {}) => new Response(cuerpo === null ? null : JSON.stringify(cuerpo), {status: estado, headers: {"Content-Type": "application/json", ...cab}});
  const errPG = (msg, code = "PGRST116", estado = 406) => json({code, details: null, hint: null, message: msg}, estado);
  let avisoTimer;
  function aviso(txt) {
    let a = document.getElementById("demo-aviso");
    if (!a) { a = document.createElement("div"); a.id = "demo-aviso"; document.body.appendChild(a); }
    a.textContent = txt; a.classList.add("ver"); clearTimeout(avisoTimer); avisoTimer = setTimeout(() => a.classList.remove("ver"), 4200);
  }
  async function cuerpoDe(init, req) {
    const b = init && init.body !== undefined ? init.body : req ? await req.clone().text() : null;
    if (b == null || b === "") return null;
    try { return JSON.parse(typeof b === "string" ? b : await new Response(b).text()); } catch (e) { return null; }
  }
  function cabecera(init, req, nombre) {
    const h = new Headers((init && init.headers) || (req && req.headers) || {});
    return h.get(nombre) || "";
  }

  async function rest(url, metodo, init, req) {
    const ruta = url.pathname.replace(/^\/rest\/v1\//, "");
    const qp = url.searchParams;
    const accept = cabecera(init, req, "Accept"), prefer = cabecera(init, req, "Prefer");
    const unaFila = accept.includes("vnd.pgrst.object");
    const devolver = (filas, estado = 200) => {
      const sel = proyectar(ruta, filas, qp.get("select") || "*");
      if (unaFila) { if (sel.length !== 1) return errPG(sel.length ? "Más de una fila" : "Ninguna fila", "PGRST116", 406); return json(sel[0], estado); }
      return json(sel, estado, {"Content-Range": `0-${Math.max(0, sel.length - 1)}/${sel.length}`});
    };

    if (ruta.startsWith("rpc/")) {
      const fn = ruta.slice(4);
      if (fn === "crm_equipo") return json(tabla("crm_perfiles").filter(p => p.activo).map(p => ({id: p.id, nombre: p.nombre, rol: p.rol})));
      if (fn === "crm_es_director") return json(yo.rol === "director");
      const sha = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
      const nuevoRegistro = async (tipo, f, e, motivo) => { // misma huella que la base real (formato AEAT)
        const rs = tabla("erp_registros"), ant = rs[rs.length - 1], fh = new Date().toISOString().slice(0, 19) + "+01:00", [aa, mm, dd] = String(f.fecha).split("-"), fe = `${dd}-${mm}-${aa}`;
        const cuota = r2(f.base * (f.iva_pct ?? 21) / 100), imp = r2(+f.base + cuota);
        const cad = tipo === "alta" ? `IDEmisorFactura=${e.nif}&NumSerieFactura=${f.numero}&FechaExpedicionFactura=${fe}&TipoFactura=${f.tipo_verifactu}&CuotaTotal=${cuota.toFixed(2)}&ImporteTotal=${imp.toFixed(2)}&Huella=${ant ? ant.huella : ""}&FechaHoraHusoGenRegistro=${fh}`
          : `IDEmisorFacturaAnulada=${e.nif}&NumSerieFacturaAnulada=${f.numero}&FechaExpedicionFacturaAnulada=${fe}&Huella=${ant ? ant.huella : ""}&FechaHoraHusoGenRegistro=${fh}`;
        const r = {id: rs.length + 1, tipo_registro: tipo, factura_id: f.id, nif_emisor: e.nif, num_serie: f.numero, fecha_expedicion: f.fecha, tipo_factura: tipo === "alta" ? f.tipo_verifactu : null,
          cuota_total: tipo === "alta" ? cuota : null, importe_total: tipo === "alta" ? imp : null, huella_anterior: ant ? ant.huella : null, fecha_hora_huso: fh, cadena: cad, huella: await sha(cad),
          motivo: motivo || null, estado_envio: e.verifactu_activo ? "pendiente" : "no_enviado", intentos: 0, respuesta: null};
        rs.push(r); return r;
      };
      if (fn === "erp_verificar_cadena") { const rs = tabla("erp_registros"), out = [];
        for (let i = 0; i < rs.length; i++) { const r = rs[i], prev = i ? rs[i - 1].huella : ""; out.push({id: r.id, num_serie: r.num_serie, tipo_registro: r.tipo_registro, huella_ok: (await sha(r.cadena)) === r.huella,
          enlace_ok: r.cadena.includes(`&Huella=${prev}&FechaHoraHusoGenRegistro=`) && (r.huella_anterior || "") === prev, factura_ok: tabla("facturas").some(f => +f.id === +r.factura_id && f.numero === r.num_serie)}); }
        return json(out); }
      if (fn === "erp_reintentar_envio") return errPG("VERI*FACTU está apagado: no se envía nada a la AEAT.", "P0001", 400);
      if (fn === "erp_anular_factura") {
        if (yo.rol !== "director") return errPG("Solo la dirección puede anular facturas.", "P0001", 400);
        const b = (await cuerpoDe(init, req)) || {}, f = tabla("facturas").find(x => +x.id === +b.p_id);
        if (!f || !f.emitida_erp) return errPG("Solo se pueden anular facturas emitidas desde el ERP.", "P0001", 400);
        if (f.estado === "anulada") return errPG(`La factura ${f.numero} ya está anulada.`, "P0001", 400);
        if (!String(b.p_motivo || "").trim()) return errPG("Indica el motivo de la anulación.", "P0001", 400);
        await nuevoRegistro("anulacion", f, tabla("erp_emisor")[0], b.p_motivo);
        Object.assign(f, {estado: "anulada", fecha_cobro: null, notas: [f.notas, `Anulada el ${new Date().toLocaleDateString("es-ES")}: ${b.p_motivo}`].filter(Boolean).join(" · ")}); guardaDB(); return json(f);
      }
      if (fn === "erp_emitir_factura") { // misma lógica que la función de la base real (supabase/erp_v1.sql), en memoria
        if (yo.rol !== "director") return errPG("Solo la dirección puede emitir facturas.", "P0001", 400);
        const p = ((await cuerpoDe(init, req)) || {}).p || {}, e = tabla("erp_emisor")[0], fs = tabla("facturas");
        const tipo = p.tipo || "otra", fecha = p.fecha || new Date().toISOString().slice(0, 10);
        if (!String(p.cliente || "").trim()) return errPG("Falta el cliente.", "P0001", 400);
        if (tipo === "rectificativa" && !fs.some(f => +f.id === +p.rectifica_id)) return errPG("Una rectificativa tiene que indicar qué factura rectifica.", "P0001", 400);
        const lineas = (p.lineas || []).map(l => l.tipo === "titulo" ? {tipo: "titulo", descripcion: l.descripcion} : {...l, tipo: "linea", cantidad: +l.cantidad || 1, total: r2((+l.cantidad || 1) * (l.pct === "" || l.pct == null ? +l.base || 0 : (+l.base || 0) * +l.pct / 100))});
        const base = r2(lineas.filter(l => l.tipo === "linea").reduce((s, l) => s + l.total, 0));
        if (!lineas.some(l => l.tipo === "linea")) return errPG("La factura no tiene líneas.", "P0001", 400);
        if (tipo !== "rectificativa" && base <= 0) return errPG("Una factura ordinaria no puede ser 0 ni negativa: usa una rectificativa.", "P0001", 400);
        const pref = tipo === "rectificativa" ? "R-" + fecha.slice(0, 4) + "/" : fecha.slice(0, 4) + "/" + fecha.slice(5, 7) + "-";
        const enSerie = fs.filter(f => String(f.numero || "").startsWith(pref) && /^\d+$/.test(String(f.numero).slice(pref.length)));
        if (enSerie.some(f => f.fecha > fecha)) return errPG("La fecha es anterior a la última factura de la serie. Las facturas de una serie van en orden.", "P0001", 400);
        const n = Math.max(0, ...enSerie.map(f => +String(f.numero).slice(pref.length))) + 1;
        const ant = fs.filter(f => f.emitida_erp).slice(-1)[0];
        const f = completar("facturas", {numero: pref + n, fecha, cliente: p.cliente, cuenta: p.cuenta || "Empresa Demo", concepto: p.concepto || null, tipo, base, irpf_pct: +p.irpf_pct || 0, iva_pct: p.iva_pct ?? 21,
          estado: "emitida", notas: p.notas || null, venta_ids: p.venta_ids || [], rectifica_id: p.rectifica_id || null, emitida_erp: true, emitida_en: new Date().toISOString(), lineas,
          descripcion: p.descripcion || null, peticionario: p.peticionario || null, cliente_nif: p.cliente_nif || null, cliente_direccion: p.cliente_direccion || null, cliente_cp: p.cliente_cp || null,
          cliente_ciudad: p.cliente_ciudad || null, cliente_provincia: p.cliente_provincia || null, vencimiento: p.vencimiento || fecha, forma_pago: p.forma_pago || e.forma_pago, emisor: {...e},
          tipo_verifactu: tipo === "rectificativa" ? (p.tipo_verifactu || "R4") : "F1", hash: null, hash_anterior: ant ? ant.hash : null});
        { const r = await nuevoRegistro("alta", f, e); f.hash = r.huella; f.hash_anterior = r.huella_anterior; }
        fs.push(f); guardaDB(); return json(f);
      }
      return json(null);
    }
    const t = ruta;
    if (metodo === "GET" || metodo === "HEAD") {
      let filas = ordenar(filtrar(visibles(t), qp), qp.get("order"));
      const off = +qp.get("offset") || 0, lim = qp.get("limit") != null ? +qp.get("limit") : Infinity;
      filas = filas.slice(off, off + lim);
      return devolver(filas);
    }
    if (yo.rol !== "director" && ["ventas", "gastos", "gastos_recurrentes", "impuestos", "facturas", "crm_perfiles", "crm_objetivos", "crm_catalogo", "crm_proyectos", "crm_productos"].includes(t))
      return errPG("En la demo, este papel no puede cambiar estos datos", "42501", 403);
    const conRep = prefer.includes("return=representation");
    if (metodo === "POST") {
      const cuerpo = await cuerpoDe(init, req); const lista = Array.isArray(cuerpo) ? cuerpo : [cuerpo];
      const merge = prefer.includes("resolution=merge-duplicates"), ignora = prefer.includes("resolution=ignore-duplicates");
      const conflicto = (qp.get("on_conflict") || "id").split(",");
      const out = [];
      for (const f0 of lista) {
        const f = {...f0};
        const previa = (merge || ignora) && tabla(t).find(r => conflicto.every(c => igual(r[c], f[c])));
        if (previa) { if (merge) { Object.assign(previa, f); completar(t, previa); } out.push(previa); continue; }
        completar(t, f); tabla(t).push(f); out.push(f);
      }
      guardaDB();
      return conRep ? devolver(out, 201) : json(null, 201);
    }
    if (metodo === "PATCH") {
      const cambios = await cuerpoDe(init, req) || {};
      const filas = filtrar(tabla(t), qp);
      filas.forEach(r => { Object.assign(r, cambios); if (["facturas", "gastos"].includes(t)) completar(t, r); if (t === "crm_leads" && !("actualizado" in cambios)) r.actualizado = new Date().toISOString(); });
      guardaDB();
      return conRep ? devolver(filas) : json(null, 204);
    }
    if (metodo === "DELETE") {
      const filas = filtrar(tabla(t), qp); const fuera = new Set(filas);
      db[t] = tabla(t).filter(r => !fuera.has(r)); guardaDB();
      return conRep ? devolver(filas) : json(null, 204);
    }
    return errPG("Método no soportado en la demo", "PGRST000", 400);
  }

  async function auth(url) {
    const p = url.pathname.replace(/^\/auth\/v1\//, "");
    if (p === "user") return json(usuarioAuth);
    if (p.startsWith("token")) return json(sesion());
    if (p === "logout") { setTimeout(salir, 50); return new Response(null, {status: 204}); }
    if (p === "recover" || p === "signup") { aviso("Demo: el alta y la recuperación de contraseña no están disponibles."); return json({}); }
    return json({});
  }

  const MSG_FUNC = {
    "crear-borrador": "Demo: en la versión real el correo queda como borrador en tu buzón para revisarlo y enviarlo.",
    "informe-semanal": "Demo: en la versión real el informe llega a tu correo en Excel y PDF.",
    "enviar-pedido": "Demo: en la versión real el pedido se envía al proveedor.",
    "invitar": "Demo: en la versión real la persona recibe un correo para crear su contraseña y entra ya activada.",
  };
  const fetchReal = window.fetch.bind(window);
  window.fetch = async function (entrada, init) {
    const req = entrada instanceof Request ? entrada : null;
    const url = new URL(req ? req.url : String(entrada), location.href);
    if (url.host !== SB_HOST) return fetchReal(entrada, init);
    const metodo = ((init && init.method) || (req && req.method) || "GET").toUpperCase();
    await new Promise(r => setTimeout(r, 40)); // imita la red
    try {
      if (url.pathname.startsWith("/rest/v1/")) return await rest(url, metodo, init, req);
      if (url.pathname.startsWith("/auth/v1/")) return await auth(url);
      if (url.pathname.startsWith("/functions/v1/")) { const fn = url.pathname.split("/").pop(); aviso(MSG_FUNC[fn] || "Demo: esta acción no envía nada."); return json({ok: true, demo: true, enviado: false}); }
      if (url.pathname.startsWith("/storage/v1/")) { aviso("Demo: los documentos y PDF no se guardan en la demo."); return json({statusCode: "400", error: "Demo", message: "En la demo no se guardan archivos"}, 400); }
    } catch (e) { console.error("[demo]", e); return errPG("Error de la demo: " + e.message, "PGRST000", 500); }
    return json({}, 404);
  };

  /* ---------- 6. Barra de la demo ---------- */
  function salir() {
    ["cdv_demo", "cdv_demo_modo", DB_KEY, LS_KEY].forEach(k => SS.removeItem(k));
    location.href = "/demo/";
  }
  window.CDV_DEMO_SALIR = salir;
  function barra() {
    const css = document.createElement("style");
    css.textContent = `
      #demo-barra{position:fixed;top:0;left:0;right:0;z-index:99990;display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;
        padding:6px 12px;background:linear-gradient(90deg,#8A6A22,#C9A24B,#8A6A22);color:#14110C;font:600 13px/1.3 Montserrat,Arial,sans-serif}
      #demo-barra b{letter-spacing:2px}
      @media (max-width:700px){#demo-barra>span{display:none}}
      #demo-barra select,#demo-barra button{font:600 12px Montserrat,Arial,sans-serif;border:1px solid #14110C;background:#F6F1E7;color:#14110C;border-radius:14px;padding:3px 10px;cursor:pointer}
      body{padding-top:38px !important}
      #demo-aviso{position:fixed;left:50%;bottom:24px;transform:translateX(-50%) translateY(20px);opacity:0;transition:.25s;z-index:99991;max-width:min(560px,92vw);
        background:#14110C;color:#F3ECDD;border:1px solid #C9A24B;border-radius:10px;padding:12px 16px;font:500 14px/1.4 Montserrat,Arial,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.4);pointer-events:none}
      #demo-aviso.ver{opacity:1;transform:translateX(-50%)}`;
    document.head.appendChild(css);
    const d = document.createElement("div"); d.id = "demo-barra";
    d.innerHTML = `<b>DEMO</b><span>Empresa ficticia · los datos son inventados y no se guarda nada</span>
      <label>Ver como <select id="demo-rol"><option value="director">Directora comercial</option><option value="closer">Closer</option><option value="setter">Setter</option></select></label>
      <button id="demo-quiero-b" type="button" style="background:#14110C;color:#E6C877">Quiero esto para mi empresa</button><button id="demo-reset" type="button">Reiniciar datos</button><button id="demo-salir" type="button">Salir</button>`;
    document.body.prepend(d);
    const ajusta = () => document.body.style.setProperty("padding-top", d.offsetHeight + "px", "important");
    ajusta(); addEventListener("resize", ajusta);
    const sel = d.querySelector("#demo-rol"); sel.value = ROL;
    sel.onchange = () => { SS.setItem("cdv_demo", sel.value); location.reload(); };
    d.querySelector("#demo-reset").onclick = () => { if (confirm("¿Volver a los datos de ejemplo del principio?")) { SS.removeItem(DB_KEY); location.reload(); } };
    d.querySelector("#demo-salir").onclick = salir;
    d.querySelector("#demo-quiero-b").onclick = () => window.CDV_QUIERO && window.CDV_QUIERO();
    // Producto único (16-12-2026): CRM + ERP + Agenda. Las demos antiguas abiertas en otro modo siguen funcionando.
    const MODO = SS.getItem("cdv_demo_modo") || "completo", enCRM = location.pathname.startsWith("/demo/crm");
    if (enCRM) document.querySelectorAll(".ir-agenda").forEach(b => { if (MODO === "completo") b.onclick = () => { location.href = "/demo/agenda/"; }; else b.style.display = "none"; });
    else document.querySelectorAll('button[title="Abrir el CRM"]').forEach(b => { if (MODO !== "completo") b.style.display = "none"; });
  }
  if (document.body) barra(); else document.addEventListener("DOMContentLoaded", barra);
})();
