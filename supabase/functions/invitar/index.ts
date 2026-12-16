// @ts-nocheck
// Alta de un comercial desde Equipo (doc sistemas/43). Solo la dirección puede usarla.
// 1. Crea la cuenta con el correo ya confirmado (contraseña aleatoria que nadie conoce).
// 2. Deja su perfil activo con el papel elegido y le asigna los proyectos.
// 3. Le envía un correo con un enlace para crear su contraseña (el mismo flujo que «He olvidado mi contraseña»).
// El enlace nunca se devuelve al navegador de la dirección: solo va al correo del comercial.
// Secretos: los de SMTP que ya usan las otras funciones (INFORME_SMTP_USER / SMTP_USER, INFORME_SMTP_PASS / SMTP_PASS, SMTP_HOST).
import nodemailer from "npm:nodemailer@6.9.14";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const ORIGENES = ["https://agenda.cdvbyjcerezo.com", "http://localhost:8080"];
const CRM = "https://agenda.cdvbyjcerezo.com/crm/";
const ROLES = ["closer", "setter", "director", "lector"];
const RX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const cors = (req) => {
  const o = req.headers.get("origin") || "";
  return { "Access-Control-Allow-Origin": ORIGENES.includes(o) ? o : ORIGENES[0], "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" };
};

Deno.serve(async (req) => {
  const h = cors(req);
  const res = (cuerpo, estado = 200) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { ...h, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  if (req.method !== "POST") return res({ error: "Método no permitido" }, 405);
  try {
    const URL_SB = Deno.env.get("SUPABASE_URL"), ANON = Deno.env.get("SUPABASE_ANON_KEY"), SERV = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const auth = req.headers.get("Authorization") || "";
    // ¿Quién llama? Solo la dirección (el papel «Solo lectura» no es dirección)
    const usuario = createClient(URL_SB, ANON, { global: { headers: { Authorization: auth } } });
    const { data: esDir, error: eDir } = await usuario.rpc("crm_es_director");
    if (eDir || esDir !== true) return res({ error: "Solo la dirección puede dar de alta a personas del equipo." }, 403);

    const b = await req.json().catch(() => ({}));
    const nombre = String(b.nombre || "").trim().slice(0, 80), email = String(b.email || "").trim().toLowerCase(), rol = String(b.rol || "closer");
    if (nombre.length < 2) return res({ error: "Falta el nombre." }, 400);
    if (!RX_EMAIL.test(email) || email.length > 120) return res({ error: "El correo no es válido." }, 400);
    if (!ROLES.includes(rol)) return res({ error: "Papel no válido." }, 400);
    const proys = Array.isArray(b.proyectos) ? b.proyectos.slice(0, 50).map(p => ({ id: String(p.id || "").slice(0, 60), socio: !!p.socio })).filter(p => p.id) : [];

    const admin = createClient(URL_SB, SERV, { auth: { persistSession: false } });
    const { data: ya } = await admin.from("crm_perfiles").select("id, activo").ilike("email", email).maybeSingle();
    if (ya) return res({ error: ya.activo ? "Esa persona ya tiene acceso al CRM." : "Esa persona ya creó su cuenta: está en «Pendientes de activar». Pulsa sobre su nombre para activarla." }, 409);
    if (proys.length) {
      const { data: existen } = await admin.from("crm_proyectos").select("id").in("id", proys.map(p => p.id));
      const ok = new Set((existen || []).map(x => x.id));
      if (proys.some(p => !ok.has(p.id))) return res({ error: "Algún proyecto no existe." }, 400);
    }

    // 1. Cuenta (el disparador crm_nuevo_usuario crea su perfil)
    const clave = crypto.randomUUID() + crypto.randomUUID();
    const { data: creado, error: eCrear } = await admin.auth.admin.createUser({ email, password: clave, email_confirm: true, user_metadata: { nombre } });
    if (eCrear) return res({ error: /already|registered|exists/i.test(eCrear.message) ? "Ya existe una cuenta con ese correo." : "No se pudo crear la cuenta: " + eCrear.message }, 400);
    const id = creado.user.id;
    const deshacer = async () => { await admin.from("crm_miembros").delete().eq("perfil_id", id); await admin.auth.admin.deleteUser(id); };

    // 2. Perfil activo, papel y proyectos
    const { error: ePerfil } = await admin.from("crm_perfiles").upsert({ id, nombre, email, rol, activo: true });
    if (ePerfil) { await deshacer(); return res({ error: "No se pudo crear el perfil: " + ePerfil.message }, 500); }
    if (proys.length) {
      let { error: eM } = await admin.from("crm_miembros").insert(proys.map(p => ({ perfil_id: id, proyecto_id: p.id, socio: p.socio })));
      if (eM && /socio/i.test(eM.message)) ({ error: eM } = await admin.from("crm_miembros").insert(proys.map(p => ({ perfil_id: id, proyecto_id: p.id }))));
      if (eM) { await deshacer(); return res({ error: "No se pudieron asignar los proyectos: " + eM.message }, 500); }
    }

    // 3. Enlace para crear la contraseña y correo de bienvenida
    const { data: enlace, error: eEnlace } = await admin.auth.admin.generateLink({ type: "recovery", email, options: { redirectTo: CRM } });
    const { data: em } = await admin.from("erp_emisor").select("nombre_comercial").eq("id", 1).maybeSingle();
    const empresa = (em && em.nombre_comercial) || "CDV by JCerezo";
    const papel = { closer: "closer", setter: "setter", director: "dirección", lector: "solo lectura" }[rol];
    let correo = false, detalle = "";
    if (!eEnlace && enlace?.properties?.action_link) try {
      const usuarioSmtp = Deno.env.get("INFORME_SMTP_USER") || Deno.env.get("SMTP_USER") || "javier@induvec.com";
      const pass = Deno.env.get("INFORME_SMTP_PASS") || Deno.env.get("SMTP_PASS");
      const t = nodemailer.createTransport({ host: Deno.env.get("SMTP_HOST") || "smtp.ionos.es", port: 465, secure: true, auth: { user: usuarioSmtp, pass } });
      await t.sendMail({ from: `"${empresa} · CRM" <${usuarioSmtp}>`, to: email, subject: `Tu acceso al CRM de ${empresa}`,
        text: `Hola ${nombre}:\n\nTe hemos dado de alta en el CRM de ${empresa} con el papel de ${papel}.\n\nPara entrar, crea tu contraseña con este enlace (caduca en unas horas):\n${enlace.properties.action_link}\n\nDespués entrarás siempre en ${CRM} con tu correo y tu contraseña.\nSi el enlace ha caducado, entra en ${CRM}, pulsa «He olvidado mi contraseña» y escribe este correo.\n\nUn saludo.` });
      correo = true;
    } catch (e) { console.error("correo", e); detalle = String(e && e.message || e).slice(0, 160); }
    else detalle = eEnlace ? eEnlace.message : "sin enlace";
    return res({ ok: true, id, correo, detalle });
  } catch (e) {
    console.error(e);
    return res({ error: "Error inesperado: " + String(e && e.message || e).slice(0, 160) }, 500);
  }
});
