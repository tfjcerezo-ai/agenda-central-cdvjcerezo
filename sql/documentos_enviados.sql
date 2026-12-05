-- Documentos enviados a clientes (05/12/2026)
-- Almacén privado «crm-documentos» + tabla crm_documentos.
-- Quien puede ver la ficha (crm_leads, con su seguridad por fila) puede ver y subir sus documentos.
-- No hay permiso de borrado: el histórico no se pierde.
begin;

insert into storage.buckets (id, name, public, file_size_limit)
values ('crm-documentos', 'crm-documentos', false, 20971520)   -- 20 MB por archivo
on conflict (id) do nothing;

create table if not exists public.crm_documentos (
  id             bigserial primary key,
  lead_id        bigint not null references public.crm_leads(id) on delete cascade,
  presupuesto_id bigint references public.crm_presupuestos(id) on delete set null,
  nombre         text not null,
  ruta           text not null unique,
  tipo           text,
  tamano         bigint,
  nota           text,
  subido_por     uuid default auth.uid(),
  creado         timestamptz not null default now()
);
create index if not exists crm_documentos_lead_idx on public.crm_documentos (lead_id, creado desc);

alter table public.crm_documentos enable row level security;

drop policy if exists crm_documentos_ver on public.crm_documentos;
create policy crm_documentos_ver on public.crm_documentos for select to authenticated
  using (exists (select 1 from public.crm_leads l where l.id = crm_documentos.lead_id));

drop policy if exists crm_documentos_subir on public.crm_documentos;
create policy crm_documentos_subir on public.crm_documentos for insert to authenticated
  with check (exists (select 1 from public.crm_leads l where l.id = crm_documentos.lead_id));

drop policy if exists crm_documentos_nota on public.crm_documentos;
create policy crm_documentos_nota on public.crm_documentos for update to authenticated
  using (exists (select 1 from public.crm_leads l where l.id = crm_documentos.lead_id))
  with check (exists (select 1 from public.crm_leads l where l.id = crm_documentos.lead_id));

-- Archivos: la carpeta es el id del lead («<lead_id>/<archivo>»)
drop policy if exists crm_docs_ver on storage.objects;
create policy crm_docs_ver on storage.objects for select to authenticated
  using (bucket_id = 'crm-documentos'
         and exists (select 1 from public.crm_leads l where l.id::text = split_part(storage.objects.name, '/', 1)));

drop policy if exists crm_docs_subir on storage.objects;
create policy crm_docs_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'crm-documentos'
              and exists (select 1 from public.crm_leads l where l.id::text = split_part(storage.objects.name, '/', 1)));

commit;
