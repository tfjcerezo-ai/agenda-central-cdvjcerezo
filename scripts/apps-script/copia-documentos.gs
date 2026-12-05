/**
 * Copia de seguridad diaria de los «Documentos enviados» del CRM de CDV by JCerezo en Google Drive (doc 24, B4).
 * Proyecto de Apps Script en la cuenta tfjcerezo@gmail.com. Sin claves: se identifica con el token de Google de la cuenta.
 * Guarda cada documento en «03 CRM y Agenda Central / Documentos enviados (copia del CRM) / <empresa>».
 * Instalar: ejecutar una vez «instalar» (pide permisos) → crea el aviso diario de las 3:00 y hace la primera copia.
 */
const URL_FUNCION = 'https://ommgkliegjhmwstitsrr.supabase.co/functions/v1/documentos-copia';
const ID_CARPETA_CRM = '1ZDJfiBIs_AeOddxI9SiCL4UqMgyZ5TZw'; // 03 CRM y Agenda Central

function copiarDocumentosCRM() {
  const props = PropertiesService.getScriptProperties();
  const ultimo = Number(props.getProperty('ultimo_id') || 0);
  const r = UrlFetchApp.fetch(URL_FUNCION, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getIdentityToken() },
    payload: JSON.stringify({ desde_id: ultimo })
  });
  if (r.getResponseCode() !== 200) throw new Error('CRM: ' + r.getResponseCode() + ' ' + r.getContentText());
  const docs = JSON.parse(r.getContentText()).documentos || [];
  const raiz = carpeta_(DriveApp.getFolderById(ID_CARPETA_CRM), 'Documentos enviados (copia del CRM)');
  let max = ultimo, copiados = 0;
  docs.forEach(function (d) {
    if (!d.url) return;
    const dest = carpeta_(raiz, String(d.empresa).replace(/[\\/:*?"<>|]/g, '-').trim() || 'Sin empresa');
    const nombre = d.id + ' - ' + d.nombre;
    if (!dest.getFilesByName(nombre).hasNext()) { dest.createFile(UrlFetchApp.fetch(d.url).getBlob().setName(nombre)); copiados++; }
    max = Math.max(max, d.id);
  });
  props.setProperty('ultimo_id', String(max));
  console.log('Documentos copiados: ' + copiados + ' (último id ' + max + ')');
}

function carpeta_(padre, nombre) { const it = padre.getFoldersByName(nombre); return it.hasNext() ? it.next() : padre.createFolder(nombre); }

function instalar() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'copiarDocumentosCRM') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('copiarDocumentosCRM').timeBased().everyDays(1).atHour(3).create();
  copiarDocumentosCRM();
}
