// @ts-nocheck
// Copia de seguridad de los «Documentos enviados» del CRM (almacén privado crm-documentos) en Google Drive (doc 24, B4).
// La llama cada noche un Apps Script de la cuenta tfjcerezo@gmail.com (scripts/apps-script/copia-documentos.gs).
// Sin claves compartidas: el Apps Script manda su token de identidad de Google y aquí se comprueba con Google
// que es de tfjcerezo@gmail.com. Devuelve los documentos nuevos (id > desde_id) con un enlace temporal de descarga (1 hora).
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
const CUENTA = "tfjcerezo@gmail.com";
const json = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { "Content-Type": "application/json" } });
Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false, error: "Método no permitido" }, 405);
  try {
    const t = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!t) return json({ ok: false, error: "Falta el token" }, 401);
    const info = await (await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(t))).json();
    const valido = info && info.email === CUENTA && String(info.email_verified) === "true" && /accounts\.google\.com$/.test(String(info.iss || "")) && Number(info.exp) * 1000 > Date.now();
    if (!valido) return json({ ok: false, error: "No autorizado" }, 403);
    const b = await req.json().catch(() => ({}));
    const desde = Number.isInteger(b?.desde_id) ? b.desde_id : 0;
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: docs, error } = await sb.from("crm_documentos").select("id, lead_id, nombre, ruta, creado").gt("id", desde).order("id").limit(200);
    if (error) throw error;
    if (!docs.length) return json({ ok: true, documentos: [] });
    const { data: ls } = await sb.from("crm_leads").select("id, empresa").in("id", [...new Set(docs.map((d) => d.lead_id))]);
    const emp = new Map((ls || []).map((l) => [l.id, l.empresa]));
    const { data: firmas, error: e2 } = await sb.storage.from("crm-documentos").createSignedUrls(docs.map((d) => d.ruta), 3600);
    if (e2) throw e2;
    const url = new Map((firmas || []).map((f) => [f.path, f.signedUrl]));
    return json({ ok: true, documentos: docs.map((d) => ({ id: d.id, nombre: d.nombre, empresa: emp.get(d.lead_id) || "Sin empresa", fecha: d.creado, url: url.get(d.ruta) || null })) });
  } catch (e) { return json({ ok: false, error: String(e?.message || e).slice(0, 300) }, 500); }
});
