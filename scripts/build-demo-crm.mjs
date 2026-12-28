// Genera /demo/crm/index.html a partir del CRM real (crm/index.html) SIN modificarlo.
// La copia carga siempre el simulador de la demo (/demo/demo.js): no habla con Supabase.
// Uso: node scripts/build-demo-crm.mjs   (volver a ejecutarlo cuando cambie el CRM)
import {readFileSync, writeFileSync, mkdirSync} from "node:fs";

let s = readFileSync(new URL("../crm/index.html", import.meta.url), "utf8");
if (s.includes("/demo/demo.js")) throw new Error("El CRM real no debe llevar el cargador de la demo");
const i = s.indexOf("<head>") + "<head>".length;
s = s.slice(0, i) + `
<meta name="robots" content="noindex">
<script>/* DEMO del CRM: copia generada por scripts/build-demo-crm.mjs. No conecta con Supabase. */
try { if (!sessionStorage.getItem("cdv_demo")) { sessionStorage.setItem("cdv_demo", "director"); sessionStorage.setItem("cdv_demo_modo", "completo"); } } catch (e) {}
document.write('<script src="/demo/acceso.js?v=3"><\\/script><script src="/demo/datos.js?v=9"><\\/script><script src="/demo/demo.js?v=9"><\\/script>');</script>` + s.slice(i);
s = s.replace("<title>", "<title>Demo · ");
// La demo no lleva las demos personales del CRM real (enlaces y seguimiento de clientes)
if (!s.includes('<script src="/crm/demos.js?v=1"></script>')) throw new Error("No encuentro demos.js");
s = s.replace(/\n<script src="\/crm\/demos\.js\?v=\d+"><\/script>/, "");
// «Instalaciones» es control interno de CDV by JCerezo: no va en la demo ni en los CRM que se venden
if (!/<script src="\/crm\/instalaciones\.js\?v=\d+"><\/script>/.test(s)) throw new Error("No encuentro instalaciones.js");
s = s.replace(/\n<script src="\/crm\/instalaciones\.js\?v=\d+"><\/script>/, "").replace(/\n *<button data-vista="instalaciones"[^\n]*/g, "").replace(/\n[^\n]*(?:instalacionesAvisos|cargarInstalaciones|vInstalaciones|enlazarInstalaciones)[^\n]*/g, "");
if (/crm_instalaciones|vInstalaciones|"instalaciones"|crm\/instalaciones\.js/.test(s)) throw new Error("La demo no debe llevar Instalaciones");
// En la demo, el tipo de cliente se elige entre los que ya tienen los leads del proyecto
const tv = "const tiposDe = (proyId) => TIPOS_CLIENTE[proyId] || [];";
if (!s.includes(tv)) throw new Error("No encuentro tiposDe");
s = s.replace(tv, 'const tiposDe = (proyId) => TIPOS_CLIENTE[proyId] || [...new Set(leads.filter(l => l.proyecto_id === proyId && l.tipo_cliente).map(l => l.tipo_cliente))].sort((a, b) => a.localeCompare(b, "es"));');
// Los contactos reales de los fabricantes no van en la demo, tampoco en el código de la página
const antes = s;
s = s.replace(/(const FAB_PEDIDO = \{)([\s\S]*?)(\n\};)/, (_, i, c, f) => i + c.replace(/get email\(\) \{[^}]*\}/g, 'email: "pedidos@fabricante.ejemplo"').replace(/get dest\(\) \{[^}]*\}/g, 'dest: "Dirección comercial"') + f);
if (s === antes) throw new Error("No encuentro FAB_PEDIDO");
// «Subir papeles» en Gastos (doc sistemas/45): solo en la demo de momento, con lectura simulada y papeles ficticios
const erp = s.match(/\n<script src="\/crm\/erp\.js\?v=\d+"><\/script>/);
if (!erp) throw new Error("No encuentro erp.js");
s = s.replace(erp[0], erp[0] + '\n<script src="/demo/papeles.js?v=2"></script>');
const pon = (a, b, que) => { if (!s.includes(a)) throw new Error("No encuentro " + que); s = s.replace(a, b); };
pon('<button class="btn btn-oro" id="nuevo-gasto">+ Nuevo gasto</button></div></div>',
  '${window.CDV_PAPELES ? CDV_PAPELES.boton() : ""}<button class="btn btn-oro" id="nuevo-gasto">+ Nuevo gasto</button></div></div>\n  ${window.CDV_PAPELES ? CDV_PAPELES.bloque() : ""}', "el botón Nuevo gasto");
pon('const ng = $("#nuevo-gasto", r); if (ng) ng.onclick = () => editarGasto(null);',
  'const ng = $("#nuevo-gasto", r); if (ng) ng.onclick = () => editarGasto(null);\n  if (window.CDV_PAPELES) CDV_PAPELES.enlazar(r);', "el enlace de Nuevo gasto");
pon('<tr class="clic" data-gasto="${g.id}"><td>${fF(g.fecha)}</td><td>${esc(g.proveedor)}',
  '<tr class="clic" data-gasto="${g.id}"><td>${fF(g.fecha)}</td><td>${esc(g.proveedor)}${window.CDV_PAPELES ? CDV_PAPELES.clip(g) : ""}', "la fila de gasto");
// Menú en tres bloques (doc sistemas/44, encargo 5): CRM · ERP (Facturación + Gastos e impuestos) · Agenda
const CRM_B = `<button data-vista="panel">Panel</button>
      <button data-vista="pipeline">Pipeline <span class="cuenta" id="c-leads"></span></button>
      <button data-vista="calendario">Calendario</button>
      <button data-vista="contactos">Contactos</button>
      <button data-vista="propuestas">Propuestas</button>
      <button data-vista="proyectos">Proyectos</button>
      <button data-vista="informe" data-solo-director hidden>Informe</button>
      <button data-vista="proveedores" data-solo-director hidden>Proveedores</button>
      <button data-vista="relaciones" data-solo-director hidden>Gestiones</button>
      <button data-vista="equipo" data-solo-director hidden>Equipo <span class="cuenta" id="c-equipo"></span></button>`;
const ERP_B = `<button data-vista="ventas" data-solo-director hidden>Facturación</button>
      <button data-vista="gastos" data-solo-director hidden>Gastos e impuestos</button>`;
const navA = s.indexOf('<nav class="menu" aria-label="Secciones">'), navB = s.indexOf("</nav>", navA);
if (navA < 0 || navB < 0) throw new Error("No encuentro el menú");
s = s.slice(0, navA) + `<nav class="menu" aria-label="Secciones">
      <div class="menu-grupo">CRM</div>
      ${CRM_B}
      <div class="menu-grupo" data-solo-director hidden>ERP</div>
      ${ERP_B}
      <div class="menu-grupo">Agenda</div>
      <button class="ir-agenda" onclick="location.href='/'">📅 Mi agenda →</button>
    ` + s.slice(navB);
const movA = s.indexOf('<button class="ir-agenda" onclick="location.href=\'/\'">📅 Agenda</button>'), movB = s.indexOf("</div>", movA);
if (movA < 0 || movB < 0) throw new Error("No encuentro el menú del móvil");
s = s.slice(0, movA) + `<span class="menu-grupo">CRM</span>${CRM_B.replace(/ <span class="cuenta"[^<]*<\/span>/g, "")}
    <span class="menu-grupo" data-solo-director hidden>ERP</span>${ERP_B}
    <span class="menu-grupo">Agenda</span><button class="ir-agenda" onclick="location.href='/'">📅 Agenda</button>
  ` + s.slice(movB);
pon('<h2>Ventas e ingresos</h2><div class="sub">${vs.length} ventas de todos los proyectos · las mismas que en Agenda Central (se actualizan solas)',
  '<h2>Facturación</h2><div class="sub">${vs.length} ventas · facturas y cobros', "la cabecera de Ventas");
pon("</style>\n</head>", `.menu-grupo{font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:var(--oro);padding:12px 12px 2px;opacity:.85}
.menu .menu-grupo:first-child{padding-top:2px}
.barra-movil .menu-grupo{padding:0 2px 0 8px;white-space:nowrap;border-left:1px solid var(--linea)}
.barra-movil .menu-grupo:first-child{border-left:0;padding-left:0}
</style>\n</head>`, "el final de los estilos");
mkdirSync(new URL("../demo/crm/", import.meta.url), {recursive: true});
writeFileSync(new URL("../demo/crm/index.html", import.meta.url), s);
console.log("demo/crm/index.html generado");
