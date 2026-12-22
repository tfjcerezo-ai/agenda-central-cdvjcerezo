-- Documentos en Gestiones y Proveedores (doc 48). Se puede ejecutar más de una vez.
-- Amplía crm_documentos: cada documento es de un cliente, de una gestión o de un proveedor (solo uno).
-- No cambia ni borra ningún documento existente, ni las reglas de los documentos de clientes.
-- Los de gestiones y proveedores solo los ve dirección («Solo lectura» los ve, sin subir). Sin permiso de borrado.
begin;
alter table public.crm_documentos add column if not exists relacion_id bigint references public.crm_relaciones(id);
alter table public.crm_documentos add column if not exists proveedor_id bigint references public.crm_proveedores(id);
alter table public.crm_documentos alter column lead_id drop not null;
alter table public.crm_documentos drop constraint if exists crm_documentos_un_dueno;
alter table public.crm_documentos add constraint crm_documentos_un_dueno check (num_nonnulls(lead_id, relacion_id, proveedor_id) = 1);
create index if not exists crm_documentos_relacion_idx on public.crm_documentos (relacion_id) where relacion_id is not null;
create index if not exists crm_documentos_proveedor_idx on public.crm_documentos (proveedor_id) where proveedor_id is not null;

drop policy if exists crm_documentos_gestion_ver on public.crm_documentos;
create policy crm_documentos_gestion_ver on public.crm_documentos for select to authenticated
  using (lead_id is null and (public.crm_es_director() or public.crm_es_lector()));
drop policy if exists crm_documentos_gestion_subir on public.crm_documentos;
create policy crm_documentos_gestion_subir on public.crm_documentos for insert to authenticated
  with check (lead_id is null and public.crm_es_director() and not public.crm_es_lector());

-- Archivos: carpetas «gest-<id>/» y «prov-<id>/» del almacén privado que ya existe
drop policy if exists crm_docs_gestion_ver on storage.objects;
create policy crm_docs_gestion_ver on storage.objects for select to authenticated
  using (bucket_id = 'crm-documentos' and name ~ '^(gest|prov)-[0-9]+/' and (public.crm_es_director() or public.crm_es_lector()));
drop policy if exists crm_docs_gestion_subir on storage.objects;
create policy crm_docs_gestion_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'crm-documentos' and name ~ '^(gest|prov)-[0-9]+/' and public.crm_es_director() and not public.crm_es_lector());
commit;
