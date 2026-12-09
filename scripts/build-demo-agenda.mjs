// Genera /demo/agenda/index.html a partir de la Agenda real (index.html) SIN modificarla.
// La copia quita todo lo propio de Javier (proyectos, tareas de ejemplo, equipo, finanzas)
// y carga el simulador de la demo (/demo/demo.js), que no habla con Supabase.
// Uso: node scripts/build-demo-agenda.mjs   (volver a ejecutarlo cuando cambie la Agenda)
import {readFileSync, writeFileSync, mkdirSync} from "node:fs";

let s = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const cambios = [];
function cambia(desc, de, a, veces = 1) {
  const n = s.split(de).length - 1;
  if (n !== veces) throw new Error(`«${desc}»: se esperaban ${veces} apariciones y hay ${n}`);
  s = s.split(de).join(a); cambios.push(desc);
}
// Sustituye el valor de «const NOMBRE = [...]» o «{...}» completo, contando corchetes
function constante(nombre, valor) {
  const ini = s.search(new RegExp(`(^|\\n)const ${nombre}\\s*=`));
  if (ini < 0) throw new Error("No encuentro const " + nombre);
  const igual = s.indexOf("=", ini), abre = s.slice(igual).search(/[\[{]/) + igual;
  const par = {"[": "]", "{": "}"}[s[abre]]; let prof = 0, i = abre, cad = null;
  for (; i < s.length; i++) {
    const c = s[i];
    if (cad) { if (c === "\\") { i++; continue; } if (c === cad) cad = null; continue; }
    if (c === "'" || c === '"' || c === "`") { cad = c; continue; }
    if (c === s[abre]) prof++; else if (c === par && --prof === 0) break;
  }
  s = s.slice(0, abre) + valor + s.slice(i + 1); cambios.push("const " + nombre);
}

// 1. Arranque de la demo: antes que nada, el simulador (aísla el almacenamiento y finge Supabase)
const i = s.indexOf("<head>") + "<head>".length;
s = s.slice(0, i) + `
<meta name="robots" content="noindex">
<script>/* DEMO de la Agenda: copia generada por scripts/build-demo-agenda.mjs. No conecta con Supabase. */
try { if (!sessionStorage.getItem("cdv_demo")) { sessionStorage.setItem("cdv_demo", "director"); sessionStorage.setItem("cdv_demo_modo", "agenda"); } } catch (e) {}
document.write('<script src="/demo/acceso.js?v=2"><\\/script><script src="/demo/datos.js?v=4"><\\/script><script src="/demo/demo.js?v=4"><\\/script>');</script>` + s.slice(i);
cambia("sin manifiesto de la app", '<link rel="manifest" href="/manifest.json">', "");
cambia("sin service worker", "navigator.serviceWorker.register('/sw.js')", "Promise.resolve()");
cambia("título", "<title>Agenda Central · CDV by JCerezo</title>", "<title>Demo · Agenda · CDV by JCerezo</title>");

// 2. Siempre la agenda de usuario (limpia), nunca la de dirección de Javier
cambia("agenda de usuario", "const esDir = perfil.rol === 'director';", "const esDir = false; // demo");
cambia("papel visible", "document.getElementById('userRol').textContent = esDir ? '👑 Director' :", "document.getElementById('userRol').textContent = perfil.rol === 'director' ? '👑 Directora comercial' : esDir ? '👑 Director' :");
cambia("pestañas de la demo", "DEFAULT_PERMISOS.comercial = ['hoy','tareas','proyectos','calendario','notas','tiempo','finanzas','comisiones','ajustes'];",
  "DEFAULT_PERMISOS.comercial = ['hoy','tareas','proyectos','calendario','notas','tiempo','finanzas'];");

cambia("finanzas: pintar lo personal al entrar", "  if(id==='ajustes') {", "  if(id==='finanzas') { try { navFin('personal', document.querySelector('#section-finanzas .vista-btn')); } catch(e) {} }\n  if(id==='ajustes') {");

cambia("botón del CRM → CRM de la demo", "onclick=\"location.href='/crm/'\"", "onclick=\"location.href='/demo/crm/'\"");
cambia("reuniones del CRM → CRM de la demo", "window.open('/crm/','_blank')", "location.href='/demo/crm/'");
cambia("recuperar contraseña → demo", '<a href="/crm/"', '<a href="/demo/crm/"');

// 3. Fuera los datos y nombres propios de Javier
for (const c of ["T0", "E0", "PROY0", "PROY_NUEVOS", "INC0", "EQUIPO0", "PROYECTOS_COMERCIALES"]) constante(c, "[]");
constante("SNOMBRES", "{}");
constante("ALIAS_AG", "{}");
constante("COLORES_SUELTOS", "{}");
const PROY = [["climatizacion", "Climatización", "#1F5BA0"], ["mantenimiento", "Contratos de mantenimiento", "#40B0A6"], ["formacion", "Formación técnica", "#9B59B6"], ["personal", "Personal", "#00CED1"]];
constante("PROY_AG", "[" + PROY.map(([k, n, c]) => `{k:'${k}',nombre:'${n}',color:'${c}'}`).join(",") + "]");
constante("PNOMBRES", "{" + PROY.map(([k, n]) => `${k}:'${n}'`).join(",") + "}");
constante("PNOMBRES_EQ", "{" + PROY.filter(p => p[0] !== "personal").map(([k, n]) => `${k}:'${n}'`).join(",") + "}");
constante("USUARIOS_BASE", "[{usuario:'laura',nombre:'Laura Martín',rol:'director',nombreEquipo:'Laura',comisionPct:5}]");
cambia("asignar: solo yo", '<option value="javier">Solo Javier</option>', '<option value="laura">Solo yo</option>', 2);
cambia("director en equipo", "Javier Cerezo Martínez (Director)", "Laura Martín (Directora)");

// 4. Desplegables escritos en el HTML: fuera los proyectos de Javier, dentro los de la demo
const JAVI = new Set(["elocrea", "liga", "cdv", "consultoria", "jbernad", "cayfi", "yiux", "zeren", "kinelia", "elogistic", "deca", "heru", "induvec", "eventos", "incubacion", "medico", "lidia", "azul-oscuro", "azul", "blanco", "azul-claro", "verde-claro", "rojo", "marron", "gris", "morado", "amarillo", "dorado"]);
let selects = 0;
s = s.replace(/(<select\b[^>]*>)([\s\S]*?)(<\/select>)/g, (todo, abre, dentro, cierra) => {
  const ops = [...dentro.matchAll(/<option\b[^>]*value="([^"]*)"[^>]*>[\s\S]*?<\/option>/g)];
  if (!ops.some(o => JAVI.has(o[1]))) return todo;
  selects++;
  const quedan = ops.filter(o => !JAVI.has(o[1])).map(o => o[0]);
  const ya = new Set(ops.map(o => o[1]));
  const nuevas = PROY.filter(([k]) => !ya.has(k)).map(([k, n]) => `<option value="${k}">${n}</option>`);
  return abre + "\n" + [...nuevas, ...quedan].join("\n") + "\n" + cierra;
});
cambios.push(selects + " desplegables limpiados");
s = s.replace(/<div class="leyenda" id="leyendaCal">[\s\S]*?<\/div>\s*<\/div>\s*(?=<div id="calFiltroUsuario")/, '<div class="leyenda" id="leyendaCal">' + PROY.map(([, n, c]) => `<div class="leyenda-item"><div class="leyenda-dot" style="background:${c}"></div>${n}</div>`).join("") + "</div>\n  ");

// 5. Comprobación: no puede quedar ningún nombre de cliente o proyecto de Javier en el código ejecutable
const prohibidos = ["Elocrea", "Kinelia", "Zeren", "CAYFI", "YIUX", "Koenraad", "Induvec", "José Bernad", "Liga New Talent", "Siroco", "Hangar48"];
// Lo visible: desplegables y leyenda (las secciones de finanzas, comisiones y equipo quedan ocultas en la demo)
const visibles = [...s.matchAll(/<select\b[\s\S]*?<\/select>/g)].map(m => m[0]).join("\n") + (s.match(/<div class="leyenda" id="leyendaCal">[\s\S]*?<\/div><\/div>/) || [""])[0];
const restos = prohibidos.filter(p => visibles.includes(p));
mkdirSync(new URL("../demo/agenda/", import.meta.url), {recursive: true});
writeFileSync(new URL("../demo/agenda/index.html", import.meta.url), s);
console.log("demo/agenda/index.html generado ·", cambios.length, "cambios");
if (restos.length) console.log("AVISO: aún aparecen en el código:", restos.join(", "));
