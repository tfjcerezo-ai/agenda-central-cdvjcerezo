-- Demos personales (doc 39): enlaces de demo por cliente y registro de visitas.
-- Separado de los datos del CRM: la demo NO accede a estas tablas; solo la función «demo» (con la clave de servicio).
-- El director las ve y gestiona desde la ficha del lead.
create table if not exists public.demo_enlaces (
  id uuid primary key default gen_random_uuid(),
  token text not null unique check (token ~ '^[A-Za-z0-9]{20,40}$'),
  lead_id bigint references public.crm_leads(id) on delete set null,
  empresa text,
  creado_por uuid,
  creado timestamptz not null default now(),
  caduca timestamptz not null,
  activo boolean not null default true,
  interno boolean not null default false,
  aviso_48h timestamptz,
  aviso_caduca timestamptz
);
create index if not exists demo_enlaces_lead on public.demo_enlaces(lead_id);
create table if not exists public.demo_visitas (
  id uuid primary key,
  enlace_id uuid not null references public.demo_enlaces(id) on delete cascade,
  inicio timestamptz not null default now(),
  ultimo timestamptz not null default now(),
  segundos integer not null default 0,
  pantallas text[] not null default '{}',
  resumido boolean not null default false
);
create index if not exists demo_visitas_enlace on public.demo_visitas(enlace_id);
alter table public.demo_enlaces enable row level security;
alter table public.demo_visitas enable row level security;
drop policy if exists demo_enlaces_director on public.demo_enlaces;
create policy demo_enlaces_director on public.demo_enlaces for all to authenticated using (public.crm_es_director()) with check (public.crm_es_director());
drop policy if exists demo_visitas_director on public.demo_visitas;
create policy demo_visitas_director on public.demo_visitas for select to authenticated using (public.crm_es_director());
revoke all on public.demo_enlaces, public.demo_visitas from anon;
grant select, insert, update on public.demo_enlaces to authenticated;
grant select on public.demo_visitas to authenticated;
