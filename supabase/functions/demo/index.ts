// @ts-nocheck
// Demos personales (doc 39). Función pública (sin sesión): la llama la demo (/demo/) con el enlace personal del cliente.
// - validar: ¿el enlace existe, está activo y no ha caducado?
// - inicio: el cliente abre la demo → se apunta la visita, se avisa a Javier (correo + móvil) y se anota en la ficha del lead.
// - latido: cada 30 s mientras la demo está a la vista → tiempo y pantallas vistas.
// - revisar: la llama pg_cron cada 15 min (cabecera x-cron-secret) → resumen de visitas en la ficha,
//   aviso si no la abren en 48 h y aviso el día antes de caducar.
// La demo nunca lee datos del CRM: esta función solo devuelve si el enlace vale y el nombre de la empresa.
// Secretos: SMTP_PASS (ya existe), DEMO_CRON_SECRET, TELEGRAM_BOT_TOKEN y TELEGRAM_CHAT_ID (avisos al móvil). Opcional: DEMO_AVISO_PARA.
import nodemailer from "npm:nodemailer@6.9.14";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const ORIGENES = ["https://agenda.cdvbyjcerezo.com", "http://localhost:8080"];
const CRM = "https://agenda.cdvbyjcerezo.com/crm/";
const cors = (req) => {
  const o = req.headers.get("origin") || "";
  return { "Access-Control-Allow-Origin": ORIGENES.includes(o) ? o : ORIGENES[0], "Access-Control-Allow-Headers": "content-type, x-cron-secret",
    "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" };
};
const RX_TOKEN = /^[A-Za-z0-9]{20,40}$/, RX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fDM = (d) => new Date(d).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", timeZone: "Europe/Madrid" });
const fHM = (d) => new Date(d).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });
const minutos = (s) => s < 60 ? "menos de 1 min" : Math.round(s / 60) + " min";

async function avisar(asunto, texto) {
  const r = { correo: false, movil: false };
  try {
    const usuario = Deno.env.get("INFORME_SMTP_USER") || Deno.env.get("SMTP_USER") || "javier@induvec.com";
    const pass = Deno.env.get("INFORME_SMTP_PASS") || Deno.env.get("SMTP_PASS");
    const t = nodemailer.createTransport({ host: Deno.env.get("SMTP_HOST") || "smtp.ionos.es", port: 465, secure: true, auth: { user: usuario, pass } });
    await t.sendMail({ from: `"CDV by JCerezo · Demos" <${usuario}>`, to: Deno.env.get("DEMO_AVISO_PARA") || "javier@cdvbyjcerezo.com", subject: asunto, text: texto + "\n\nAbrir el CRM: " + CRM });
    r.correo = true;
  } catch (e) { console.error("correo", e); r.error = String(e && e.message || e).slice(0, 200); }
  // Aviso al móvil por Telegram (bot propio de Javier). ntfy.sh se descartó: desde Supabase agota el cupo diario compartido.
  const bot = Deno.env.get("TELEGRAM_BOT_TOKEN"), chat = Deno.env.get("TELEGRAM_CHAT_ID");
  if (bot && chat) try {
    const x = await fetch(`https://api.telegram.org/bot${bot}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text: `👀 ${asunto}\n\n${texto}\n\n${CRM}`, disable_web_page_preview: true }) });
    r.movil = x.ok; if (!x.ok) r.telegram = x.status + " " + (await x.text()).slice(0, 200);
  } catch (e) { console.error("telegram", e); r.telegram = String(e).slice(0, 200); }
  return r;
}

Deno.serve(async (req) => {
  const H = cors(req);
  const res = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { ...H, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: H });
  if (req.method !== "POST") return res({ ok: false }, 405);
  let b = {};
  try { b = JSON.parse(await req.text()); } catch { return res({ ok: false, motivo: "peticion" }, 400); }
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const ahora = new Date();

  if (b.accion === "revisar" || b.accion === "probar_aviso") {
    const sec = Deno.env.get("DEMO_CRON_SECRET") || "";
    if (!sec || req.headers.get("x-cron-secret") !== sec) return res({ ok: false }, 401);
    // Prueba de los avisos (correo + móvil), solo con la clave de pg_cron
    if (b.accion === "probar_aviso") return res({ ok: true, ...(await avisar("Prueba de avisos de la demo", "Si te llega este mensaje, los avisos de la demo funcionan.")) });
    const hecho = { resumenes: 0, avisos48: 0, avisosCaduca: 0 };
    // 1) Visitas terminadas (sin latido en 20 min) → resumen en la ficha del lead
    const corte = new Date(ahora.getTime() - 20 * 60000).toISOString();
    const { data: vs } = await sb.from("demo_visitas").select("*, demo_enlaces(lead_id, creado_por, interno)").eq("resumido", false).lt("ultimo", corte).limit(100);
    for (const v of vs || []) {
      const e = v.demo_enlaces || {};
      if (e.lead_id && !e.interno && v.segundos > 0)
        await sb.from("crm_actividad").insert({ lead_id: e.lead_id, autor_id: e.creado_por, tipo: "nota",
          texto: `Demo vista ${fDM(v.inicio)} a las ${fHM(v.inicio)}: ${minutos(v.segundos)}${v.pantallas.length ? " · Pantallas: " + v.pantallas.join(", ") : ""}` });
      await sb.from("demo_visitas").update({ resumido: true }).eq("id", v.id);
      if (e.lead_id && !e.interno && v.segundos > 0) hecho.resumenes++;
    }
    // 2) Enlaces sin abrir 48 h después de crearlos
    const hace48 = new Date(ahora.getTime() - 48 * 3600000).toISOString();
    const { data: sinAbrir } = await sb.from("demo_enlaces").select("*, demo_visitas(id)").eq("activo", true).eq("interno", false).is("aviso_48h", null).lt("creado", hace48).gt("caduca", ahora.toISOString()).limit(50);
    for (const e of sinAbrir || []) {
      if (e.demo_visitas && e.demo_visitas.length) { await sb.from("demo_enlaces").update({ aviso_48h: ahora.toISOString() }).eq("id", e.id); continue; }
      await avisar(`${e.empresa || "Un cliente"} no ha abierto la demo`, `Le enviaste la demo el ${fDM(e.creado)} y en 48 horas no la ha abierto. Buen momento para insistir con una llamada o un WhatsApp. El enlace caduca el ${fDM(e.caduca)}.`);
      await sb.from("demo_enlaces").update({ aviso_48h: ahora.toISOString() }).eq("id", e.id); hecho.avisos48++;
    }
    // 3) Enlaces que caducan en las próximas 24 h
    const en24 = new Date(ahora.getTime() + 24 * 3600000).toISOString();
    const { data: caducan } = await sb.from("demo_enlaces").select("*").eq("activo", true).eq("interno", false).is("aviso_caduca", null).gt("caduca", ahora.toISOString()).lt("caduca", en24).limit(50);
    for (const e of caducan || []) {
      await avisar(`La demo de ${e.empresa || "un cliente"} caduca mañana`, `El enlace caduca el ${fDM(e.caduca)} a las ${fHM(e.caduca)}. Si quieres darle más tiempo, abre su ficha en el CRM y pulsa «+7 días».`);
      await sb.from("demo_enlaces").update({ aviso_caduca: ahora.toISOString() }).eq("id", e.id); hecho.avisosCaduca++;
    }
    return res({ ok: true, ...hecho });
  }

  // Acciones de la demo: siempre con el enlace personal
  const token = String(b.token || "");
  if (!RX_TOKEN.test(token)) return res({ ok: false, motivo: "no_existe" });
  const { data: e } = await sb.from("demo_enlaces").select("*").eq("token", token).maybeSingle();
  if (!e) return res({ ok: false, motivo: "no_existe" });
  if (!e.activo) return res({ ok: false, motivo: "desactivado" });
  if (new Date(e.caduca) < ahora) return res({ ok: false, motivo: "caducado" });

  if (b.accion === "validar") return res({ ok: true, empresa: e.interno ? null : e.empresa, caduca: e.caduca });

  const visita = String(b.visita || "");
  if (!RX_UUID.test(visita)) return res({ ok: false, motivo: "peticion" }, 400);

  if (b.accion === "inicio") {
    const { data: previa } = await sb.from("demo_visitas").select("id, enlace_id").eq("id", visita).maybeSingle();
    if (previa) return res({ ok: previa.enlace_id === e.id });
    // ¿Hubo otra visita de este enlace en los últimos 30 min? Entonces no se repite el aviso.
    const { data: recientes } = await sb.from("demo_visitas").select("id").eq("enlace_id", e.id).gt("ultimo", new Date(ahora.getTime() - 30 * 60000).toISOString()).limit(1);
    const { count } = await sb.from("demo_visitas").select("id", { count: "exact", head: true }).eq("enlace_id", e.id);
    const { error } = await sb.from("demo_visitas").insert({ id: visita, enlace_id: e.id });
    if (error) return res({ ok: false }, 500);
    if (e.interno || (recientes && recientes.length)) return res({ ok: true });
    const vez = (count || 0) + 1;
    const r = await avisar(`${e.empresa || "Un cliente"} está viendo la demo`, `${e.empresa || "El cliente"} acaba de abrir la demo${vez > 1 ? ` (${vez}.ª vez)` : ""}, ${fDM(ahora)} a las ${fHM(ahora)}. Es buen momento para contactar con él.`);
    if (e.lead_id) {
      await sb.from("crm_actividad").insert({ lead_id: e.lead_id, autor_id: e.creado_por, tipo: "nota",
        texto: `Demo abierta por el cliente${vez > 1 ? ` (${vez}.ª vez)` : ""}, ${fDM(ahora)} a las ${fHM(ahora)}${r.correo || r.movil ? "" : " · el aviso no se pudo enviar"}` });
      await sb.from("crm_leads").update({ proximo_paso: "Contactar: ha abierto la demo", proximo_paso_fecha: ahora.toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" }) }).eq("id", e.lead_id);
    }
    return res({ ok: true });
  }

  if (b.accion === "latido") {
    const { data: v } = await sb.from("demo_visitas").select("*").eq("id", visita).eq("enlace_id", e.id).maybeSingle();
    if (!v) return res({ ok: false });
    const mas = Math.max(0, Math.min(60, Math.round(+b.segundos || 0)));
    const nuevas = (Array.isArray(b.pantallas) ? b.pantallas : []).map(p => String(p).replace(/[^\p{L}\p{N} ·+\-]/gu, "").trim().slice(0, 40)).filter(Boolean);
    const pantallas = [...new Set([...(v.pantallas || []), ...nuevas])].slice(0, 30);
    await sb.from("demo_visitas").update({ segundos: Math.min(4 * 3600, v.segundos + mas), pantallas, ultimo: ahora.toISOString(), resumido: false }).eq("id", v.id);
    return res({ ok: true });
  }
  return res({ ok: false, motivo: "accion" }, 400);
});
