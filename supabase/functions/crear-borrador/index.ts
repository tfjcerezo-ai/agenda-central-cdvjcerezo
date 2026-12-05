// Deja un correo como BORRADOR en la carpeta «Borradores» de javier@induvec.com (IMAP de IONOS), con copia a comercial@induvec.com.
// No envía nada: Javi lo revisa y lo envía desde su correo (doc 24, B1). Solo el director del CRM.
import MailComposer from "npm:nodemailer@6.9.14/lib/mail-composer/index.js";
import { ImapFlow } from "npm:imapflow@1.0.164";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const ORIGENES = ["https://agenda.cdvbyjcerezo.com"];
const cors = (o: string | null) => ({ "Access-Control-Allow-Origin": o && ORIGENES.includes(o) ? o : ORIGENES[0], "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" });
const emailOk = (s: unknown) => typeof s === "string" && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(s) && s.length <= 160;

Deno.serve(async (req) => {
  const h = cors(req.headers.get("origin"));
  const json = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { ...h, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  if (req.method !== "POST") return json({ ok: false, error: "Método no permitido" }, 405);
  try {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const { data: esDir, error: eDir } = await sb.rpc("crm_es_director");
    if (eDir || esDir !== true) return json({ ok: false, error: "Solo el director puede preparar borradores" }, 403);
    const { lead_id, para, asunto, texto } = (await req.json()) || {};
    if (!emailOk(para)) return json({ ok: false, error: "Correo de destino no válido" }, 400);
    if (typeof asunto !== "string" || !asunto.trim() || asunto.length > 200) return json({ ok: false, error: "Asunto no válido" }, 400);
    if (typeof texto !== "string" || !texto.trim() || texto.length > 20000) return json({ ok: false, error: "Texto no válido" }, 400);
    const { data: l, error: eL } = await sb.from("crm_leads").select("id").eq("id", lead_id).single();
    if (eL || !l) return json({ ok: false, error: "Lead no encontrado" }, 404);

    const usuario = Deno.env.get("SMTP_USER") || "javier@induvec.com";
    const COPIA = Deno.env.get("COPIA_PEDIDOS") || "comercial@induvec.com";
    const html = texto.split(/\n{2,}/).map((p) => "<p>" + p.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>") + "</p>").join("");
    const raw: Uint8Array = await new Promise((ok, ko) => new MailComposer({
      from: `"Javier Cerezo · INDUVEC" <${usuario}>`, to: para, cc: para.toLowerCase() === COPIA.toLowerCase() ? undefined : COPIA,
      replyTo: usuario, subject: asunto.trim(), text: texto, html: `<div style="font-family:Arial,sans-serif;font-size:14px">${html}</div>`, date: new Date(),
    }).compile().build((e: Error | null, m: Uint8Array) => e ? ko(e) : ok(m)));

    const imap = new ImapFlow({ host: Deno.env.get("IMAP_HOST") || "imap.ionos.es", port: 993, secure: true, auth: { user: usuario, pass: Deno.env.get("SMTP_PASS")! }, logger: false });
    await imap.connect();
    const carpetas = await imap.list();
    const dr = carpetas.find((c: { specialUse?: string }) => c.specialUse === "\\Drafts") || carpetas.find((c: { path: string }) => /^(INBOX[./])?(borradores|drafts|draft)$/i.test(c.path));
    if (!dr) { await imap.logout(); return json({ ok: false, error: "No encuentro la carpeta de borradores" }, 500); }
    await imap.append(dr.path, raw, ["\\Draft", "\\Seen"]);
    await imap.logout();
    return json({ ok: true, carpeta: dr.path, cuenta: usuario });
  } catch (e) { return json({ ok: false, error: String((e as Error)?.message || e).slice(0, 300) }, 500); }
});
