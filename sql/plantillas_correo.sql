-- Doc 24, B1 · Plantillas de los 3 correos de la campaña (por proyecto). Solo el director.
create table if not exists crm_plantillas (
  id bigserial primary key,
  proyecto_id text not null default 'todos',
  n int not null check (n between 1 and 3),
  asunto text not null,
  cuerpo text not null,
  actualizado timestamptz not null default now(),
  unique (proyecto_id, n)
);
alter table crm_plantillas enable row level security;
drop policy if exists "plantillas_director" on crm_plantillas;
create policy "plantillas_director" on crm_plantillas for all using (crm_es_director()) with check (crm_es_director());
