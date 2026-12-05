// Solo lectura: devuelve asunto, destinatario, fecha y texto de los últimos correos de «Elementos enviados» de javier@induvec.com,
// para sacar las plantillas de la campaña (doc 24, B1). Autorizado por Javi el 05/12/2026. Solo el director del CRM.
import { ImapFlow } from "npm:imapflow@1.0.164";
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
      // Primero solo la cabecera y la estructura (sin descargar adjuntos); luego, solo la parte de texto de cada correo
      const lista: { seq: number; env: any; parte: string | null; adj: string[] }[] = [];
      const buscar = (n: any, r: { parte: string | null; adj: string[] }) => {
        if (!n) return; if (n.childNodes) n.childNodes.forEach((c: any) => buscar(c, r));
        else if (n.disposition === "attachment" || n.dispositionParameters?.filename) r.adj.push(n.dispositionParameters?.filename || n.parameters?.name || "adjunto");
        else if (!r.parte && n.type === "text/plain") r.parte = n.part || "1";
      };
      if (total) for await (const m of imap.fetch(`${Math.max(1, total - max + 1)}:*`, { envelope: true, bodyStructure: true })) {
        const r = { parte: null as string | null, adj: [] as string[] }; buscar(m.bodyStructure, r); lista.push({ seq: m.seq, env: m.envelope, ...r });
      }
      for (const x of lista) {
        let texto = "";
        if (x.parte) { const { content } = await imap.download(String(x.seq), x.parte); const trozos: Uint8Array[] = []; for await (const c of content) trozos.push(c); texto = new TextDecoder().decode(await new Blob(trozos).arrayBuffer()); }
        out.push({ fecha: x.env?.date, para: (x.env?.to || []).map((t: any) => t.address).join(", "), asunto: x.env?.subject || "", texto: texto.slice(0, 3500), adjuntos: x.adj });
      }
    } finally { lock.release(); }
    await imap.logout();
    return json({ ok: true, carpeta: sent.path, correos: out.reverse() });
  } catch (e) { return json({ ok: false, error: String((e as Error)?.message || e).slice(0, 300) }, 500); }
});
