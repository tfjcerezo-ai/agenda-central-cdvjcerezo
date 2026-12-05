// Genera supabase/functions/informe-semanal/index.ts juntando la plantilla y crm/informe-nucleo.js
// (así el envío del lunes y la pantalla del CRM calculan exactamente igual). Uso: node scripts/build-informe.mjs
import { readFileSync, writeFileSync } from "node:fs";
const nucleo = readFileSync(new URL("../crm/informe-nucleo.js", import.meta.url), "utf8");
const plantilla = readFileSync(new URL("./informe-semanal.plantilla.ts", import.meta.url), "utf8");
writeFileSync(new URL("../supabase/functions/informe-semanal/index.ts", import.meta.url), plantilla.replace("/*__NUCLEO__*/", "// Núcleo copiado de crm/informe-nucleo.js\n" + nucleo));
console.log("informe-semanal/index.ts generado");
