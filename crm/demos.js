/* Demos personales desde la ficha del lead (doc 39). Solo el director.
   Crea un enlace personal a la demo (/demo/?d=CLAVE) con caducidad, lo envía por WhatsApp o correo
   y muestra si el cliente la ha abierto, cuánto tiempo y qué pantallas ha visto.
   Tablas: demo_enlaces y demo_visitas (solo el director las ve). Avisos: función «demo» + pg_cron. */
(function () {
  "use strict";
  const BASE = "https://agenda.cdvbyjcerezo.com/demo/";
  const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const nuevaClave = () => { const r = crypto.getRandomValues(new Uint8Array(24)); let s = ""; for (const x of r) s += LETRAS[x % LETRAS.length]; return s; };
  const urlDe = (e) => BASE + "?d=" + e.token;
  const fDM = (d) => new Date(d).toLocaleDateString("es-ES", {day: "numeric", month: "short"});
  const fDMH = (d) => new Date(d).toLocaleString("es-ES", {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"});
  const min = (s) => !s ? "0 min" : s < 60 ? "< 1 min" : Math.round(s / 60) + " min";
  const telWa = (l) => { let t = String(l.movil || l.telefono || "").replace(/\D/g, ""); if (!t) return ""; if (t.length === 9) t = "34" + t; return t; };
  const texto = (l, e) => `Hola${l.contacto ? " " + String(l.contacto).split(" ")[0] : ""}, te paso tu acceso personal a la demo del sistema de dirección comercial de CDV by JCerezo (CRM y Agenda):\n\n${urlDe(e)}\n\nEs un entorno de prueba con datos inventados, puedes tocarlo todo. El enlace estará activo hasta el ${new Date(e.caduca).toLocaleDateString("es-ES", {day: "numeric", month: "long"})}.\n\nCuando lo veas, lo comentamos.\n\nJavier Cerezo · CDV by JCerezo`;
  const estado = (e) => !e.activo ? ["Desactivada", "p-neutro"] : new Date(e.caduca) < new Date() ? ["Caducada", "p-neutro"] : ["Activa", "p-ok"];

  async function pintar(caja, l) {
    const {data, error} = await sb.from("demo_enlaces").select("*, demo_visitas(inicio, ultimo, segundos, pantallas)").eq("lead_id", l.id).order("creado", {ascending: false});
    if (!caja.isConnected) return;
    if (error) { caja.innerHTML = `<div class="bloque" style="padding:10px 14px;font-size:13px;color:var(--texto2)">Demo personal: no se pudo cargar (${esc(error.message)})</div>`; return; }
    const lista = data || [];
    caja.innerHTML = `<div class="bloque" style="padding:12px 14px">
      <div class="etiq" style="margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:8px">Demo personal
        <span style="display:flex;gap:6px;align-items:center"><select class="entrada" id="demo-dias" aria-label="Días de validez" style="width:auto;padding:4px 8px">${[3, 7, 14, 30].map(d => `<option value="${d}" ${d === 7 ? "selected" : ""}>${d} días</option>`).join("")}</select><button class="btn btn-oro" type="button" id="demo-nueva">Enviar demo</button></span></div>
      ${lista.length ? `<ul class="lista">${lista.map(e => { const [et, cl] = estado(e), vs = e.demo_visitas || [], seg = vs.reduce((s, v) => s + (v.segundos || 0), 0), pant = [...new Set(vs.flatMap(v => v.pantallas || []))], ult = vs.map(v => v.ultimo).sort().pop(), viva = et === "Activa";
        return `<li style="display:block">
          <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><span>Creada ${fDM(e.creado)} · caduca ${fDM(e.caduca)} <span class="pildora ${cl}">${et}</span></span>
            <b style="font-weight:600">${vs.length ? `Abierta ${vs.length} ${vs.length === 1 ? "vez" : "veces"} · ${min(seg)}` : `<span style="color:var(--aviso)">Sin abrir</span>`}</b></div>
          ${vs.length ? `<small style="display:block;color:var(--texto2);margin-top:4px">Última visita: ${fDMH(ult)}${pant.length ? " · Ha visto: " + esc(pant.join(", ")) : ""}</small>` : ""}
          ${viva ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><button class="btn" type="button" data-demo-copiar="${e.id}">Copiar enlace</button>${telWa(l) ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${telWa(l)}?text=${encodeURIComponent(texto(l, e))}">WhatsApp</a>` : ""}<a class="btn" href="mailto:${encodeURIComponent(l.email || "")}?subject=${encodeURIComponent("Tu acceso a la demo · CDV by JCerezo")}&body=${encodeURIComponent(texto(l, e))}">Correo</a><button class="btn" type="button" data-demo-alargar="${e.id}">+7 días</button><button class="btn" type="button" data-demo-quitar="${e.id}" style="color:var(--mal)">Desactivar</button></div>` : ""}
        </li>`; }).join("")}</ul>` : `<p style="margin:0;font-size:13px;color:var(--texto2)">Crea un enlace personal: el cliente ve la demo completa (CRM y Agenda) con su nombre en la portada. Te avisamos al móvil y al correo cuando la abra.</p>`}
    </div>`;
    const recarga = () => pintar(caja, l);
    caja.querySelector("#demo-nueva").onclick = async () => {
      const dias = +caja.querySelector("#demo-dias").value || 7;
      const caduca = new Date(); caduca.setDate(caduca.getDate() + dias); caduca.setHours(23, 59, 0, 0);
      const {data: e, error: er} = await sb.from("demo_enlaces").insert({token: nuevaClave(), lead_id: l.id, empresa: l.empresa, creado_por: yo.id, caduca: caduca.toISOString(), activo: true}).select().single();
      if (er) return fallo(er, "No se pudo crear el enlace de la demo");
      await sb.from("crm_actividad").insert({lead_id: l.id, autor_id: yo.id, tipo: "nota", texto: `Enlace de demo creado (caduca el ${fDM(e.caduca)})`});
      try { await navigator.clipboard.writeText(urlDe(e)); aviso("Enlace creado y copiado. Envíalo por WhatsApp o correo"); } catch (x) { aviso("Enlace creado. Envíalo por WhatsApp o correo"); }
      recarga();
    };
    caja.querySelectorAll("[data-demo-copiar]").forEach(b => b.onclick = async () => { const e = lista.find(x => x.id === b.dataset.demoCopiar); try { await navigator.clipboard.writeText(urlDe(e)); aviso("Enlace copiado"); } catch (x) { prompt("Copia el enlace:", urlDe(e)); } });
    caja.querySelectorAll("[data-demo-alargar]").forEach(b => b.onclick = async () => {
      const e = lista.find(x => x.id === b.dataset.demoAlargar), base = new Date(Math.max(Date.now(), new Date(e.caduca).getTime())); base.setDate(base.getDate() + 7);
      const {error: er} = await sb.from("demo_enlaces").update({caduca: base.toISOString(), aviso_caduca: null}).eq("id", e.id);
      if (er) return fallo(er, "No se pudo alargar"); aviso("Demo alargada hasta el " + fDM(base)); recarga();
    });
    caja.querySelectorAll("[data-demo-quitar]").forEach(b => b.onclick = async () => {
      if (!confirm("¿Desactivar este enlace? El cliente ya no podrá abrir la demo con él.")) return;
      const {error: er} = await sb.from("demo_enlaces").update({activo: false}).eq("id", b.dataset.demoQuitar);
      if (er) return fallo(er, "No se pudo desactivar"); aviso("Enlace desactivado: ya no abre la demo"); recarga();
    });
  }
  window.cargarDemos = function (capa, l) {
    const caja = capa && capa.querySelector("#demo-caja");
    if (!caja || typeof esDir !== "function" || !esDir()) return;
    pintar(caja, l).catch(e => console.error("[demos]", e));
  };
})();
