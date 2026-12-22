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
    const { data: docs, error } = await sb.from("crm_documentos").select("id, lead_id, relacion_id, proveedor_id, nombre, ruta, creado").gt("id", desde).order("id").limit(200);
    if (error) throw error;
    if (!docs.length) return json({ ok: true, documentos: [] });
    // Cada documento es de un cliente, de una gestión o de un proveedor (doc 48): se busca el nombre en su tabla
    const nombres = async (tabla: string, col: string, campo: string) => {
      const ids = [...new Set(docs.map((d) => d[campo]).filter((x) => x != null))];
      if (!ids.length) return new Map();
      const { data, error: e } = await sb.from(tabla).select("id, " + col).in("id", ids);
      if (e) throw e;
      return new Map((data || []).map((x) => [x.id, x[col]]));
    };
    const [emp, ges, prov] = await Promise.all([nombres("crm_leads", "empresa", "lead_id"), nombres("crm_relaciones", "nombre", "relacion_id"), nombres("crm_proveedores", "nombre", "proveedor_id")]);
    const carpeta = (d) => d.proveedor_id != null ? "Proveedor - " + (prov.get(d.proveedor_id) || d.proveedor_id) : d.relacion_id != null ? "Gestión - " + (ges.get(d.relacion_id) || d.relacion_id) : emp.get(d.lead_id) || "Sin empresa";
    const { data: firmas, error: e2 } = await sb.storage.from("crm-documentos").createSignedUrls(docs.map((d) => d.ruta), 3600);
    if (e2) throw e2;
    const url = new Map((firmas || []).map((f) => [f.path, f.signedUrl]));
    return json({ ok: true, documentos: docs.map((d) => ({ id: d.id, nombre: d.nombre, empresa: carpeta(d), fecha: d.creado, url: url.get(d.ruta) || null })) });
  } catch (e) { return json({ ok: false, error: String(e?.message || e).slice(0, 300) }, 500); }
});
