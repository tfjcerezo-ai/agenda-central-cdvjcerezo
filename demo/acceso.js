/* =====================================================================
   Acceso y seguimiento de la DEMO de CDV by JCerezo (doc 39)
   - La demo solo se abre con un enlace personal: /demo/?d=CLAVE
     (lo crea Javier desde la ficha del lead en su CRM).
   - Comprueba el enlace con la función «demo» de Supabase y, si vale,
     apunta la visita: tiempo con la demo a la vista y pantallas vistas.
   - No lee ningún dato del CRM: solo si el enlace vale y el nombre de
     la empresa para la portada.
   Se carga ANTES de /demo/demo.js, con el fetch real del navegador.
   ===================================================================== */
(function () {
  "use strict";
  const FN = "https://ommgkliegjhmwstitsrr.supabase.co/functions/v1/demo";
  const fetchReal = window.fetch.bind(window);
  const SS = window.sessionStorage;
  const K_TOKEN = "cdv_demo_token", K_VISITA = "cdv_demo_visita", K_INICIO = "cdv_demo_inicio", K_EMPRESA = "cdv_demo_empresa";
  const get = (k) => { try { return SS.getItem(k); } catch (e) { return null; } };
  const set = (k, v) => { try { SS.setItem(k, v); } catch (e) {} };

  // 1) Clave del enlace: de la dirección (?d=) o de esta pestaña
  const url = new URL(location.href);
  const deUrl = url.searchParams.get("d");
  if (deUrl && /^[A-Za-z0-9]{20,40}$/.test(deUrl)) {
    if (get(K_TOKEN) !== deUrl) { set(K_TOKEN, deUrl); try { SS.removeItem(K_VISITA); SS.removeItem(K_INICIO); } catch (e) {} }
    url.searchParams.delete("d"); history.replaceState(null, "", url.pathname + url.search + url.hash);
  }
  const token = get(K_TOKEN);

  // 2) Velo mientras se comprueba el enlace (y pantalla de bloqueo si no vale)
  const MSG = {
    sin: ["Esta demo es personal", "Para verla necesitas el enlace que te hemos enviado. Si no lo tienes, pídelo a javier@cdvbyjcerezo.com."],
    no_existe: ["Enlace no válido", "Este enlace de demo no existe. Revisa que lo hayas copiado entero o pide uno nuevo a javier@cdvbyjcerezo.com."],
    caducado: ["Tu enlace ha caducado", "El acceso a la demo ya no está activo. Si quieres volver a verla, escríbenos a javier@cdvbyjcerezo.com y te lo renovamos."],
    desactivado: ["Enlace desactivado", "Este acceso a la demo ya no está activo. Escríbenos a javier@cdvbyjcerezo.com si quieres volver a verla."],
    red: ["No hemos podido comprobar tu acceso", "Revisa tu conexión a internet y vuelve a cargar la página."],
  };
  const css = document.createElement("style");
  css.textContent = `#demo-velo{position:fixed;inset:0;z-index:2147483000;background:#0E0C09 radial-gradient(circle at 80% 20%,rgba(201,162,75,.22),rgba(14,12,9,0) 55%);
    color:#F3ECDD;display:flex;align-items:center;justify-content:center;padding:24px;font-family:Montserrat,Arial,sans-serif;text-align:center}
    #demo-velo .caja{max-width:520px}#demo-velo img{width:84px;border-radius:6px;margin-bottom:18px}
    #demo-velo h2{font-family:'Cormorant Garamond',Georgia,serif;font-size:40px;line-height:1.05;margin:0 0 12px;color:#E6C877;font-weight:600}
    #demo-velo p{color:#CFC6B4;font-size:16px;line-height:1.6;margin:0}
    #demo-velo .punto{width:10px;height:10px;border-radius:50%;background:#C9A24B;margin:0 auto;animation:dv 1s infinite alternate}
    @keyframes dv{from{opacity:.25}to{opacity:1}}`;
  document.documentElement.appendChild(css);
  const velo = document.createElement("div"); velo.id = "demo-velo"; velo.innerHTML = `<div class="punto" aria-label="Comprobando el acceso"></div>`;
  let abierta = false; // el enlace ya se ha comprobado y vale: no volver a poner el velo
  const ponVelo = () => { if (!abierta && !velo.isConnected) (document.body || document.documentElement).appendChild(velo); };
  ponVelo(); document.addEventListener("DOMContentLoaded", ponVelo);
  const bloquear = (motivo) => {
    window.CDV_DEMO_BLOQUEADA = true;
    const [t, p] = MSG[motivo] || MSG.sin;
    velo.innerHTML = `<div class="caja"><img src="/crm/img/logo-cdv.png" alt="CDV by JCerezo"><h2>${t}</h2><p>${p}</p></div>`;
    ponVelo();
  };
  const post = (o) => fetchReal(FN, {method: "POST", headers: {"Content-Type": "text/plain"}, body: JSON.stringify(o), keepalive: true}).then(r => r.json());

  if (!token) { bloquear("sin"); return; }

  // 3) Seguimiento: tiempo con la demo a la vista y pantallas
  const pantallaActual = () => {
    const p = location.pathname;
    if (p.startsWith("/demo/crm")) { const b = document.querySelector('.menu button[aria-current="true"]'); return "CRM · " + (b ? b.textContent.replace(/\d+/g, "").trim() : "Panel"); }
    if (p.startsWith("/demo/agenda")) { const b = document.querySelector(".nav-btn.active"); return "Agenda · " + (b ? b.textContent.replace(/\d+/g, "").trim() : "Hoy"); }
    return "Portada";
  };
  let visita = get(K_VISITA);
  if (!visita) { visita = (crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16))); set(K_VISITA, visita); }
  let segundos = 0, vistas = new Set(), ultimo = Date.now();
  const contar = () => { const a = Date.now(); if (document.visibilityState === "visible") segundos += (a - ultimo) / 1000; ultimo = a; if (document.visibilityState === "visible") vistas.add(pantallaActual()); };
  const enviar = () => {
    contar(); const s = Math.min(60, Math.round(segundos)); if (s < 1 && !vistas.size) return;
    const cuerpo = {accion: "latido", token, visita, segundos: s, pantallas: [...vistas].slice(0, 10)};
    segundos = Math.max(0, segundos - s); vistas = new Set();
    post(cuerpo).catch(() => {});
  };

  post({accion: "validar", token}).then(r => {
    if (!r || !r.ok) { try { SS.removeItem(K_TOKEN); } catch (e) {} return bloquear(r && r.motivo || "no_existe"); }
    if (r.empresa) set(K_EMPRESA, r.empresa); else try { SS.removeItem(K_EMPRESA); } catch (e) {}
    window.dispatchEvent(new CustomEvent("cdv-demo-acceso", {detail: {empresa: r.empresa || null, caduca: r.caduca}}));
    abierta = true; velo.remove();
    if (!get(K_INICIO)) post({accion: "inicio", token, visita}).then(x => { if (x && x.ok) set(K_INICIO, "1"); }).catch(() => {});
    ultimo = Date.now();
    setInterval(contar, 5000);
    setInterval(enviar, 30000);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") enviar(); else ultimo = Date.now(); });
    addEventListener("pagehide", enviar);
  }).catch(() => bloquear("red"));
})();
