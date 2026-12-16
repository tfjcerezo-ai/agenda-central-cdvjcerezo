-- ERP v1 · Emisión de facturas desde el CRM (CDV by JCerezo)
-- - erp_emisor: datos fiscales del emisor (una fila). Los datos reales se cargan aparte, nunca en este repositorio público.
-- - facturas: columnas nuevas para las facturas emitidas desde el ERP (líneas, cliente completo, encadenado).
-- - erp_emitir_factura(): única vía para emitir. Numeración correlativa sin huecos por serie:
--     ordinarias  AAAA/MM-n  (sigue la serie que ya usa Javier)
--     rectificativas  R-AAAA/n  (serie específica, art. 15 RD 1619/2012)
-- - erp_proteger(): una factura emitida no se puede borrar ni modificar (solo su cobro, notas, PDF y ventas enlazadas).
--   Los errores se corrigen con una factura rectificativa.
-- - Encadenado (hash SHA-256 con la anterior) preparado para VERI*FACTU. NO se envía nada a la AEAT.

create extension if not exists pgcrypto with schema extensions;

-- 1. Emisor
create table if not exists public.erp_emisor (
  id int primary key default 1 check (id = 1),
  nombre text not null,              -- titular (persona física o razón social)
  nombre_comercial text,
  direccion text, cp text, ciudad text, provincia text,
  telefono text, email text,
  logo text,                         -- ruta del logo para la factura (p. ej. /crm/img/logo-cdv.png)
  nif text not null,
  forma_pago text default 'Transferencia',
  iban text,
  irpf_pct numeric default 7,
  iva_pct numeric default 21,
  verifactu_activo boolean not null default false,  -- apagado hasta que Javier decida
  actualizado timestamptz not null default now()
);
alter table public.erp_emisor enable row level security;
drop policy if exists erp_emisor_director on public.erp_emisor;
create policy erp_emisor_director on public.erp_emisor for all using (crm_es_director()) with check (crm_es_director());
drop policy if exists lector_lee on public.erp_emisor;
create policy lector_lee on public.erp_emisor for select using (crm_es_lector());
drop policy if exists lector_no_inserta on public.erp_emisor;
create policy lector_no_inserta on public.erp_emisor as restrictive for insert with check (not crm_es_lector());
drop policy if exists lector_no_cambia on public.erp_emisor;
create policy lector_no_cambia on public.erp_emisor as restrictive for update using (not crm_es_lector()) with check (not crm_es_lector());
drop policy if exists lector_no_borra on public.erp_emisor;
create policy lector_no_borra on public.erp_emisor as restrictive for delete using (not crm_es_lector());
revoke all on public.erp_emisor from anon;

-- 2. Columnas nuevas en facturas
alter table public.facturas
  add column if not exists emitida_erp boolean not null default false,
  add column if not exists emitida_en timestamptz,
  add column if not exists lineas jsonb,
  add column if not exists descripcion text,
  add column if not exists peticionario text,
  add column if not exists cliente_nif text,
  add column if not exists cliente_direccion text,
  add column if not exists cliente_cp text,
  add column if not exists cliente_ciudad text,
  add column if not exists cliente_provincia text,
  add column if not exists vencimiento date,
  add column if not exists forma_pago text,
  add column if not exists emisor jsonb,
  add column if not exists lead_id bigint,
  add column if not exists hash text,
  add column if not exists hash_anterior text;

-- 3. Protección de las facturas emitidas
create or replace function public.erp_proteger() returns trigger
language plpgsql set search_path = public as $$
-- irpf, iva y total son columnas calculadas: en este punto aún no tienen valor (se recalculan de base e impuestos, que sí se comparan)
declare libres text[] := array['estado','fecha_cobro','notas','pdf','venta_ids','irpf','iva','total'];
begin
  if tg_op = 'DELETE' then
    if old.emitida_erp then raise exception 'La factura % está emitida: no se puede borrar. Para corregirla, emite una rectificativa.', old.numero; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if new.emitida_erp and coalesce(current_setting('erp.emitiendo', true), '') <> '1' then
      raise exception 'Las facturas del ERP solo se crean con «Emitir factura».';
    end if;
    return new;
  end if;
  if old.emitida_erp then
    if (to_jsonb(new) - libres) is distinct from (to_jsonb(old) - libres) then
      raise exception 'La factura % está emitida: no se puede modificar. Para corregirla, emite una rectificativa.', old.numero;
    end if;
    if new.estado not in ('emitida', 'cobrada') then
      raise exception 'Una factura emitida solo puede estar pendiente de cobro o cobrada. Para anularla, emite una rectificativa.';
    end if;
  elsif new.emitida_erp then
    raise exception 'Una factura registrada a mano no se puede convertir en factura del ERP.';
  end if;
  return new;
end $$;
drop trigger if exists erp_proteger on public.facturas;
create trigger erp_proteger before insert or update or delete on public.facturas
  for each row execute function public.erp_proteger();

-- 4. Emitir una factura
create or replace function public.erp_emitir_factura(p jsonb) returns public.facturas
language plpgsql security definer set search_path = public, extensions as $$
declare
  e public.erp_emisor; f public.facturas;
  v_tipo text := coalesce(nullif(p->>'tipo', ''), 'otra');
  v_fecha date := coalesce((p->>'fecha')::date, current_date);
  v_pref text; v_re text; v_n int; v_num text; v_ult date;
  v_lineas jsonb := '[]'::jsonb; l jsonb; v_tot numeric; v_base numeric := 0; v_hay boolean := false;
  v_irpf numeric; v_iva numeric; v_total numeric; v_prev text; v_hash text;
begin
  if not crm_es_director() or crm_es_lector() then raise exception 'Solo la dirección puede emitir facturas.'; end if;
  select * into e from public.erp_emisor where id = 1;
  if not found or coalesce(e.nif, '') = '' then raise exception 'Faltan los datos fiscales del emisor.'; end if;
  if v_tipo not in ('liquidacion', 'a_cuenta', 'otra', 'rectificativa') then raise exception 'Tipo de factura no válido.'; end if;
  if coalesce(trim(p->>'cliente'), '') = '' then raise exception 'Falta el cliente.'; end if;
  if v_fecha > current_date then raise exception 'La fecha no puede ser posterior a hoy.'; end if;
  if v_tipo = 'rectificativa' then
    if p->>'rectifica_id' is null or not exists (select 1 from public.facturas where id = (p->>'rectifica_id')::bigint) then
      raise exception 'Una rectificativa tiene que indicar qué factura rectifica.';
    end if;
  end if;

  -- Líneas: el importe de cada línea lo calcula la base de datos, no el navegador
  for l in select * from jsonb_array_elements(coalesce(p->'lineas', '[]'::jsonb)) loop
    if coalesce(l->>'tipo', 'linea') = 'titulo' then
      v_lineas := v_lineas || jsonb_build_array(jsonb_build_object('tipo', 'titulo', 'descripcion', left(coalesce(l->>'descripcion', ''), 200)));
    else
      if coalesce(trim(l->>'descripcion'), '') = '' then raise exception 'Hay una línea sin descripción.'; end if;
      v_tot := round(coalesce((l->>'cantidad')::numeric, 1) * case when nullif(l->>'pct', '') is null then coalesce((l->>'base')::numeric, 0)
                                                                 else coalesce((l->>'base')::numeric, 0) * (l->>'pct')::numeric / 100 end, 2);
      v_lineas := v_lineas || jsonb_build_array(jsonb_build_object('tipo', 'linea', 'cantidad', coalesce((l->>'cantidad')::numeric, 1),
        'descripcion', left(l->>'descripcion', 300), 'base', coalesce((l->>'base')::numeric, 0), 'pct', nullif(l->>'pct', '')::numeric, 'total', v_tot));
      v_base := v_base + v_tot; v_hay := true;
    end if;
  end loop;
  if not v_hay then raise exception 'La factura no tiene líneas.'; end if;
  if v_base = 0 then raise exception 'La base imponible no puede ser 0.'; end if;
  if v_tipo <> 'rectificativa' and v_base < 0 then raise exception 'Una factura ordinaria no puede ser negativa: usa una rectificativa.'; end if;

  -- Numeración: un solo emisor a la vez, sin huecos ni repetidos
  perform pg_advisory_xact_lock(hashtext('erp_emitir_factura'));
  if v_tipo = 'rectificativa' then
    v_pref := 'R-' || to_char(v_fecha, 'YYYY') || '/'; v_re := '^R-' || to_char(v_fecha, 'YYYY') || '/0*([0-9]+)$';
  else
    v_pref := to_char(v_fecha, 'YYYY/MM') || '-'; v_re := '^' || to_char(v_fecha, 'YYYY/MM') || '-0*([0-9]+)$';
  end if;
  select coalesce(max((substring(numero from v_re))::int), 0) + 1, max(fecha) into v_n, v_ult
    from public.facturas where numero ~ v_re;
  if v_ult is not null and v_fecha < v_ult then
    raise exception 'La fecha (%) es anterior a la última factura de la serie (%). Las facturas de una serie van en orden.', v_fecha, v_ult;
  end if;
  v_num := v_pref || v_n;

  v_irpf := coalesce((p->>'irpf_pct')::numeric, e.irpf_pct, 0);
  v_iva := coalesce((p->>'iva_pct')::numeric, e.iva_pct, 0);
  v_total := round(v_base * v_iva / 100, 2) + v_base - round(v_base * v_irpf / 100, 2);

  -- Encadenado con la anterior factura emitida (preparado para VERI*FACTU; no se envía nada)
  select hash into v_prev from public.facturas where emitida_erp order by emitida_en desc, id desc limit 1;
  v_hash := encode(digest(concat_ws('|', e.nif, v_num, v_fecha::text, to_char(v_total, 'FM9999999990.00'), coalesce(v_prev, '')), 'sha256'), 'hex');

  perform set_config('erp.emitiendo', '1', true);
  insert into public.facturas (numero, fecha, cliente, cuenta, concepto, tipo, base, irpf_pct, iva_pct, estado, notas, venta_ids, rectifica_id,
      emitida_erp, emitida_en, lineas, descripcion, peticionario, cliente_nif, cliente_direccion, cliente_cp, cliente_ciudad, cliente_provincia,
      vencimiento, forma_pago, emisor, lead_id, hash, hash_anterior)
    values (v_num, v_fecha, trim(p->>'cliente'), coalesce(nullif(p->>'cuenta', ''), 'CDV by JCerezo'), nullif(p->>'concepto', ''), v_tipo, v_base, v_irpf, v_iva,
      'emitida', nullif(p->>'notas', ''), coalesce(array(select jsonb_array_elements_text(p->'venta_ids'))::bigint[], '{}'), nullif(p->>'rectifica_id', '')::bigint,
      true, now(), v_lineas, nullif(p->>'descripcion', ''), nullif(p->>'peticionario', ''), nullif(p->>'cliente_nif', ''), nullif(p->>'cliente_direccion', ''),
      nullif(p->>'cliente_cp', ''), nullif(p->>'cliente_ciudad', ''), nullif(p->>'cliente_provincia', ''),
      coalesce(nullif(p->>'vencimiento', '')::date, v_fecha), coalesce(nullif(p->>'forma_pago', ''), e.forma_pago),
      to_jsonb(e) - 'actualizado' - 'verifactu_activo', nullif(p->>'lead_id', '')::bigint, v_hash, v_prev)
    returning * into f;
  perform set_config('erp.emitiendo', '', true);
  return f;
end $$;
revoke all on function public.erp_emitir_factura(jsonb) from public, anon;
grant execute on function public.erp_emitir_factura(jsonb) to authenticated;

-- 5. Borradores: facturas en preparación, sin número. Se pueden cambiar y borrar; no cuentan en las cifras.
--    Se pueden imprimir como «FACTURA PROFORMA» (sin validez fiscal). Al emitir, el borrador desaparece.
create table if not exists public.erp_borradores (
  id bigserial primary key,
  cliente text,
  base numeric,
  datos jsonb not null,
  creado_por uuid default auth.uid(),
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
alter table public.erp_borradores enable row level security;
drop policy if exists erp_borradores_director on public.erp_borradores;
create policy erp_borradores_director on public.erp_borradores for all using (crm_es_director()) with check (crm_es_director());
drop policy if exists lector_lee on public.erp_borradores;
create policy lector_lee on public.erp_borradores for select using (crm_es_lector());
drop policy if exists lector_no_inserta on public.erp_borradores;
create policy lector_no_inserta on public.erp_borradores as restrictive for insert with check (not crm_es_lector());
drop policy if exists lector_no_cambia on public.erp_borradores;
create policy lector_no_cambia on public.erp_borradores as restrictive for update using (not crm_es_lector()) with check (not crm_es_lector());
drop policy if exists lector_no_borra on public.erp_borradores;
create policy lector_no_borra on public.erp_borradores as restrictive for delete using (not crm_es_lector());
revoke all on public.erp_borradores from anon;
