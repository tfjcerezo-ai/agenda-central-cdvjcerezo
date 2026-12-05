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

/*__NUCLEO__*/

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
