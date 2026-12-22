/* Documentos de Gestiones y Proveedores (doc 48). Usa el mismo almacén privado y la misma tabla que los documentos
   de los clientes (crm-documentos / crm_documentos), con la columna relacion_id o proveedor_id. Solo dirección. */
(function () {
  "use strict";
  const MAX = 20971520;
  window.bloqueDocsGestion = () => window.CDV_DEMO ? "" : `<div id="dg" style="margin-top:12px"><div class="etiq" style="margin-bottom:4px">Documentos</div>
    <ul class="lista" id="dg-lista" style="max-height:220px;overflow:auto"><li>Cargando…</li></ul>
    ${esLector() ? "" : `<div id="dg-subir" style="margin-top:8px"><div class="rejilla-campos"><div class="campo"><label for="dg-file">Archivo (máx. 20 MB)</label><input id="dg-file" type="file"></div>
    <div class="campo"><label for="dg-nota">Nota (opcional)</label><input id="dg-nota" placeholder="Ej.: Tarifa 2027"></div></div>
    <button class="btn" type="button" id="dg-btn" style="margin-top:8px">+ Subir documento</button></div>`}</div>`;

  // campo: "relacion_id" o "proveedor_id"
  window.enlazarDocsGestion = function (campo, id, alSubir) {
    const caja = document.getElementById("dg"); if (!caja) return;
    const ul = caja.querySelector("#dg-lista"), almacen = sb.storage.from("crm-documentos");
    async function listar() {
      const {data, error} = await sb.from("crm_documentos").select("*").eq(campo, id).order("creado", {ascending: false});
      if (!caja.isConnected) return;
      if (error) {
        const falta = /column|schema cache/i.test(error.message);
        ul.innerHTML = `<li>${falta ? "Los documentos aún no están activados en la base de datos." : "No se pudieron cargar: " + esc(error.message)}</li>`;
        const s = caja.querySelector("#dg-subir"); if (s && falta) s.style.display = "none"; return;
      }
      ul.innerHTML = data.map(d => `<li style="align-items:flex-start"><span class="crece"><b style="font-weight:500;overflow-wrap:anywhere">📄 ${esc(d.nombre)}</b>
        <small>${esc(fF(String(d.creado).slice(0, 10)))}${d.tamano ? " · " + tamTxt(d.tamano) : ""}${d.nota ? " · " + esc(d.nota) : ""}</small></span>
        <button class="btn-texto" type="button" data-dg-ver="${esc(d.ruta)}">Ver</button><button class="btn-texto" type="button" data-dg-bajar="${esc(d.ruta)}" data-dg-nombre="${esc(d.nombre)}">Descargar</button></li>`).join("") || "<li>Aún no hay documentos.</li>";
      ul.querySelectorAll("[data-dg-ver]").forEach(b => b.onclick = async () => {
        const w = window.open("", "_blank"); // se abre antes de esperar, para que el móvil no lo bloquee
        const {data: s, error: e} = await almacen.createSignedUrl(b.dataset.dgVer, 300);
        if (e) { if (w) w.close(); return fallo(e, "No se pudo abrir el documento"); }
        if (w) { w.opener = null; w.location.href = s.signedUrl; } else location.href = s.signedUrl;
      });
      ul.querySelectorAll("[data-dg-bajar]").forEach(b => b.onclick = async () => {
        const {data: s, error: e} = await almacen.createSignedUrl(b.dataset.dgBajar, 300, {download: b.dataset.dgNombre});
        if (e) return fallo(e, "No se pudo descargar el documento"); location.href = s.signedUrl;
      });
    }
    listar();
    const btn = caja.querySelector("#dg-btn"); if (!btn) return;
    btn.onclick = async () => {
      const inp = caja.querySelector("#dg-file"), file = inp.files[0], campoNota = caja.querySelector("#dg-nota");
      if (!file) return aviso("Elige un archivo", true);
      if (file.size > MAX) return aviso("El archivo pasa de 20 MB", true);
      const limpio = file.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.\-]+/g, "_").slice(-120);
      const ruta = `${campo === "proveedor_id" ? "prov" : "gest"}-${id}/${Date.now()}-${limpio}`, nota = campoNota.value.trim() || null;
      btn.disabled = true; btn.textContent = "Subiendo…";
      try {
        const up = await almacen.upload(ruta, file, {contentType: file.type || "application/octet-stream", upsert: false}); if (up.error) throw up.error;
        const ins = await sb.from("crm_documentos").insert({[campo]: id, nombre: file.name, ruta, tipo: file.type || null, tamano: file.size, nota}); if (ins.error) throw ins.error;
        if (alSubir) await alSubir(file.name, nota);
        aviso("Documento guardado"); inp.value = ""; campoNota.value = ""; await listar();
      } catch (e) { fallo(e, "No se pudo subir el documento"); }
      btn.disabled = false; btn.textContent = "+ Subir documento";
    };
  };
})();
