-- Doc 24, A4 · Informe semanal por correo cada lunes a primera hora (07:00 en invierno, 08:00 en verano; pg_cron va en UTC).
-- Requisitos: función «informe-semanal» desplegada y secreto INFORME_CRON_SECRET puesto en Supabase (Edge Functions → Secrets).
-- Sustituir <CLAVE_CRON> por el mismo valor del secreto y <ANON_KEY> por la clave pública (la misma que usa el CRM).
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('informe-semanal') where exists (select 1 from cron.job where jobname = 'informe-semanal');
select cron.schedule('informe-semanal', '0 6 * * 1', $$
  select net.http_post(
    url := 'https://ommgkliegjhmwstitsrr.supabase.co/functions/v1/informe-semanal',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer <ANON_KEY>', 'x-cron-secret', '<CLAVE_CRON>'),
    body := '{"per":"semana","desp":1}'::jsonb,
    timeout_milliseconds := 60000);
$$);
-- Comprobar: select * from cron.job; · Últimas ejecuciones: select * from cron.job_run_details order by start_time desc limit 5;
