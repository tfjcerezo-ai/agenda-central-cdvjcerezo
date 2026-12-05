// Solo lectura: devuelve asunto, destinatario, fecha y texto de los últimos correos de «Elementos enviados» de javier@induvec.com,
// para sacar las plantillas de la campaña (doc 24, B1). Autorizado por Javi el 05/12/2026. Solo el director del CRM.
import { ImapFlow } from "npm:imapflow@1.0.164";
import { simpleParser } from "npm:mailparser@3.7.1";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
const ORIGENES = ["https://agenda.cdvbyjcerezo.com"];
const cors = (o: string | null) => ({ "Access-Control-Allow-Origin": o && ORIGENES.includes(o) ? o : ORIGENES[0], "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" });
Deno.serve(async (req) => {
  const h = cors(req.headers.get("origin"));
  const json = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { ...h, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  try {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const { data: esDir } = await sb.rpc("crm_es_director");
    if (esDir !== true) return json({ ok: false, error: "Solo el director" }, 403);
    const b = await req.json().catch(() => ({}));
    const max = Math.min(Number(b?.max) || 60, 150);
    const usuario = Deno.env.get("SMTP_USER") || "javier@induvec.com";
    const imap = new ImapFlow({ host: Deno.env.get("IMAP_HOST") || "imap.ionos.es", port: 993, secure: true, auth: { user: usuario, pass: Deno.env.get("SMTP_PASS")! }, logger: false });
    await imap.connect();
    const carpetas = await imap.list();
    const sent = carpetas.find((c: { specialUse?: string }) => c.specialUse === "\\Sent") || carpetas.find((c: { path: string }) => /^(INBOX[./])?(elementos enviados|enviados|sent items|sent)$/i.test(c.path));
    const lock = await imap.getMailboxLock(sent.path);
    const out: unknown[] = [];
    try {
      const total = (imap.mailbox as { exists: number }).exists;
      if (total) for await (const m of imap.fetch(`${Math.max(1, total - max + 1)}:*`, { source: true })) {
        const p = await simpleParser(m.source);
        out.push({ fecha: p.date, para: (p.to as { text?: string })?.text || "", asunto: p.subject || "", texto: String(p.text || "").slice(0, 3500), adjuntos: (p.attachments || []).map((a: { filename?: string }) => a.filename) });
      }
    } finally { lock.release(); }
    await imap.logout();
    return json({ ok: true, carpeta: sent.path, correos: out.reverse() });
  } catch (e) { return json({ ok: false, error: String((e as Error)?.message || e).slice(0, 300) }, 500); }
});
