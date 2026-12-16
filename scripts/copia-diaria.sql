-- Copia diaria con historial (CDV by JCerezo · Agenda Central + CRM)
-- Complementa la copia cada 6 h a Google Sheets (que solo guarda la última versión).
-- Cada noche guarda una foto completa de todas las tablas de public, con su fecha.
-- Conserva: los últimos 30 días + el día 1 de cada mes durante 12 meses.
-- Aprobado por Javier el 16-12-2026. Nada de esto borra ni cambia datos de las tablas reales.

create schema if not exists copias;
revoke all on schema copias from public, anon, authenticated;

create table if not exists copias.instantaneas (
  id bigserial primary key,
  fecha date not null default current_date,
  tabla text not null,
  filas int not null,
  datos jsonb not null,
  creado timestamptz not null default now(),
  unique (fecha, tabla)
);
revoke all on copias.instantaneas from public, anon, authenticated;

create or replace function copias.hacer_copia() returns text
language plpgsql security definer set search_path = public, copias as $$
declare t record; n int; total int := 0; tablas int := 0;
begin
  for t in select table_name from information_schema.tables
           where table_schema = 'public' and table_type = 'BASE TABLE' order by 1 loop
    execute format('select count(*) from public.%I', t.table_name) into n;
    execute format(
      'insert into copias.instantaneas (fecha, tabla, filas, datos)
       select current_date, %L, %s, coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x
       on conflict (fecha, tabla) do update set filas = excluded.filas, datos = excluded.datos, creado = now()',
      t.table_name, n, t.table_name);
    total := total + n; tablas := tablas + 1;
  end loop;
  delete from copias.instantaneas
   where fecha < current_date - 30
     and not (extract(day from fecha) = 1 and fecha >= current_date - 365);
  return format('%s tablas, %s filas', tablas, total);
end $$;
revoke all on function copias.hacer_copia() from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.unschedule('copia-diaria') where exists (select 1 from cron.job where jobname = 'copia-diaria');
select cron.schedule('copia-diaria', '0 3 * * *', 'select copias.hacer_copia()');  -- 03:00 UTC = 04:00 Madrid

-- Primera copia al instalar:
select copias.hacer_copia();

-- CONSULTAS ÚTILES (no se ejecutan solas)
-- Qué copias hay:      select fecha, count(*) tablas, sum(filas) filas from copias.instantaneas group by 1 order by 1 desc;
-- Ver una tabla tal como estaba un día:
--   select jsonb_array_elements(datos) from copias.instantaneas where tabla = 'crm_leads' and fecha = '2026-12-16';
-- Restaurar: se hace a mano y solo con autorización de Javier (recuperar filas concretas, nunca pisar la tabla entera sin revisar).
