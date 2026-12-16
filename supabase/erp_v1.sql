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
  verifactu_activo boolean not null default false,  -- apagado: con false no se envía nada ni sale QR en la factura
  qr_activo boolean not null default false,          -- QR y leyenda «VERI*FACTU» en la factura (cuando sea obligatorio)
  qr_posicion text not null default 'abajo' check (qr_posicion in ('abajo', 'arriba')),  -- abajo a la derecha, junto a los datos de pago
  qr_url text,                                       -- URL del servicio de cotejo de la AEAT (pendiente de confirmar con su documento técnico)
  sif_nombre text default 'CRM CDV by JCerezo',      -- identificación del sistema informático de facturación
  sif_id text default 'CD',
  sif_version text default '1.0',
  productor_nombre text,
  productor_nif text,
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
  add column if not exists hash_anterior text,
  add column if not exists tipo_verifactu text;

-- 3. Protección de las facturas emitidas
create or replace function public.erp_proteger() returns trigger
language plpgsql set search_path = public as $$
-- irpf, iva y total son columnas calculadas: en este punto aún no tienen valor (se recalculan de base e impuestos, que sí se comparan)
declare libres text[] := array['estado','fecha_cobro','notas','pdf','venta_ids','irpf','iva','total'];  -- tipo_verifactu no es libre: va en el registro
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
  if coalesce(current_setting('erp.emitiendo', true), '') = '1' then return new; end if;  -- la propia emisión guarda la huella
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

-- 3 bis. Registros de facturación (RD 1007/2023 y Orden HAC/1177/2024): uno por factura emitida (alta) o anulada (anulación).
--   Huella SHA-256 según el documento técnico de la AEAT, comprobada con sus ejemplos oficiales:
--   alta:      IDEmisorFactura=…&NumSerieFactura=…&FechaExpedicionFactura=DD-MM-AAAA&TipoFactura=…&CuotaTotal=…&ImporteTotal=…&Huella=<anterior>&FechaHoraHusoGenRegistro=AAAA-MM-DDThh:mm:ss+hh:mm
--   anulación: IDEmisorFacturaAnulada=…&NumSerieFacturaAnulada=…&FechaExpedicionFacturaAnulada=…&Huella=<anterior>&FechaHoraHusoGenRegistro=…
--   El primer registro lleva «Huella=» vacío. Resultado en hexadecimal en mayúsculas.
--   Los registros no se pueden modificar ni borrar. Estado de envío: «no_enviado» mientras VERI*FACTU esté apagado.
create table if not exists public.erp_registros (
  id bigserial primary key,
  tipo_registro text not null check (tipo_registro in ('alta', 'anulacion')),
  factura_id bigint references public.facturas(id),
  nif_emisor text not null,
  nombre_emisor text,
  num_serie text not null,
  fecha_expedicion date not null,
  tipo_factura text,                 -- F1, F2, R1…R5 (solo alta)
  cuota_total numeric,               -- suma de cuotas de IVA (solo alta)
  importe_total numeric,             -- base + IVA, sin restar retenciones (solo alta; pendiente de confirmar con la AEAT)
  anterior_num_serie text, anterior_fecha date, huella_anterior text,
  fecha_hora_huso text not null,     -- AAAA-MM-DDThh:mm:ss+hh:mm (hora de Madrid)
  cadena text not null,              -- texto exacto sobre el que se calcula la huella
  huella text not null,
  sif jsonb,                         -- sistema informático: nombre, id, versión, productor
  motivo text,                       -- anulaciones: por qué se anula
  -- Cola de envío a la AEAT (se usará cuando VERI*FACTU esté activo):
  -- no_enviado (apagado) · pendiente · enviado · aceptado · aceptado_con_errores · rechazado
  estado_envio text not null default 'no_enviado'
    check (estado_envio in ('no_enviado', 'pendiente', 'enviado', 'aceptado', 'aceptado_con_errores', 'rechazado')),
  intentos int not null default 0,
  ultimo_intento timestamptz,
  respuesta text,                    -- código y descripción del error que devuelva la AEAT
  csv text,                          -- código seguro de verificación de la AEAT cuando lo acepte
  creado timestamptz not null default now()
);
alter table public.erp_registros enable row level security;
drop policy if exists erp_registros_director on public.erp_registros;
create policy erp_registros_director on public.erp_registros for select using (crm_es_director());
drop policy if exists lector_lee on public.erp_registros;
create policy lector_lee on public.erp_registros for select using (crm_es_lector());
revoke all on public.erp_registros from anon;
revoke insert, update, delete on public.erp_registros from authenticated;   -- solo las funciones del ERP los crean
create or replace function public.erp_registros_inmutables() returns trigger language plpgsql as $$
declare envio text[] := array['estado_envio', 'intentos', 'ultimo_intento', 'respuesta', 'csv'];
begin
  if tg_op = 'UPDATE' and (to_jsonb(new) - envio) = (to_jsonb(old) - envio) then return new; end if;
  raise exception 'Los registros de facturación no se pueden modificar ni borrar.';
end $$;
drop trigger if exists erp_registros_inmutables on public.erp_registros;
create trigger erp_registros_inmutables before update or delete on public.erp_registros for each row execute function public.erp_registros_inmutables();

-- Importes con punto decimal y 2 decimales, como irán en el XML
create or replace function public.erp_num(n numeric) returns text language sql immutable as $$ select to_char(round(n, 2), 'FM999999999990.00') $$;

create or replace function public.erp_nuevo_registro(p_tipo text, p_factura public.facturas, e public.erp_emisor, p_motivo text default null) returns public.erp_registros
language plpgsql security definer set search_path = public, extensions as $$
declare r public.erp_registros; ant public.erp_registros; v_fh text; v_cad text;
begin
  set local timezone = 'Europe/Madrid';
  v_fh := to_char(clock_timestamp(), 'YYYY-MM-DD"T"HH24:MI:SSTZH:TZM');
  select * into ant from public.erp_registros where nif_emisor = e.nif order by id desc limit 1;
  if p_tipo = 'alta' then
    v_cad := 'IDEmisorFactura=' || trim(e.nif) || '&NumSerieFactura=' || trim(p_factura.numero)
      || '&FechaExpedicionFactura=' || to_char(p_factura.fecha, 'DD-MM-YYYY') || '&TipoFactura=' || p_factura.tipo_verifactu
      || '&CuotaTotal=' || erp_num(round(p_factura.base * p_factura.iva_pct / 100, 2))
      || '&ImporteTotal=' || erp_num(p_factura.base + round(p_factura.base * p_factura.iva_pct / 100, 2))
      || '&Huella=' || coalesce(ant.huella, '') || '&FechaHoraHusoGenRegistro=' || v_fh;
  else
    v_cad := 'IDEmisorFacturaAnulada=' || trim(e.nif) || '&NumSerieFacturaAnulada=' || trim(p_factura.numero)
      || '&FechaExpedicionFacturaAnulada=' || to_char(p_factura.fecha, 'DD-MM-YYYY')
      || '&Huella=' || coalesce(ant.huella, '') || '&FechaHoraHusoGenRegistro=' || v_fh;
  end if;
  insert into public.erp_registros (tipo_registro, factura_id, nif_emisor, nombre_emisor, num_serie, fecha_expedicion, tipo_factura, cuota_total, importe_total,
      anterior_num_serie, anterior_fecha, huella_anterior, fecha_hora_huso, cadena, huella, sif, motivo)
    values (p_tipo, p_factura.id, trim(e.nif), e.nombre, p_factura.numero, p_factura.fecha,
      case when p_tipo = 'alta' then p_factura.tipo_verifactu end,
      case when p_tipo = 'alta' then round(p_factura.base * p_factura.iva_pct / 100, 2) end,
      case when p_tipo = 'alta' then p_factura.base + round(p_factura.base * p_factura.iva_pct / 100, 2) end,
      ant.num_serie, ant.fecha_expedicion, ant.huella, v_fh, v_cad, upper(encode(digest(convert_to(v_cad, 'UTF8'), 'sha256'), 'hex')),
      jsonb_build_object('nombre', e.sif_nombre, 'id', e.sif_id, 'version', e.sif_version, 'productor', e.productor_nombre, 'productor_nif', e.productor_nif), nullif(trim(p_motivo), ''))
    returning * into r;
  -- Con VERI*FACTU activo, el registro entra en la cola de envío; apagado, se queda «no_enviado»
  if e.verifactu_activo then update public.erp_registros set estado_envio = 'pendiente' where id = r.id returning * into r; end if;
  return r;
end $$;
revoke all on function public.erp_nuevo_registro(text, public.facturas, public.erp_emisor, text) from public, anon, authenticated;

-- 4. Emitir una factura
create or replace function public.erp_emitir_factura(p jsonb) returns public.facturas
language plpgsql security definer set search_path = public, extensions as $$
declare
  e public.erp_emisor; f public.facturas;
  v_tipo text := coalesce(nullif(p->>'tipo', ''), 'otra');
  v_fecha date := coalesce((p->>'fecha')::date, current_date);
  v_pref text; v_re text; v_n int; v_num text; v_ult date;
  v_lineas jsonb := '[]'::jsonb; l jsonb; v_tot numeric; v_base numeric := 0; v_hay boolean := false;
  v_irpf numeric; v_iva numeric; v_total numeric; r public.erp_registros;
begin
  if not crm_es_director() or crm_es_lector() then raise exception 'Solo la dirección puede emitir facturas.'; end if;
  select * into e from public.erp_emisor where id = 1;
  if not found or coalesce(e.nif, '') = '' then raise exception 'Faltan los datos fiscales del emisor.'; end if;
  if v_tipo not in ('liquidacion', 'a_cuenta', 'otra', 'rectificativa') then raise exception 'Tipo de factura no válido.'; end if;
  if v_tipo = 'rectificativa' and coalesce(nullif(p->>'tipo_verifactu', ''), 'R4') not in ('R1', 'R2', 'R3', 'R4', 'R5') then raise exception 'Tipo de rectificativa no válido.'; end if;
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


  perform set_config('erp.emitiendo', '1', true);
  insert into public.facturas (numero, fecha, cliente, cuenta, concepto, tipo, base, irpf_pct, iva_pct, estado, notas, venta_ids, rectifica_id,
      emitida_erp, emitida_en, lineas, descripcion, peticionario, cliente_nif, cliente_direccion, cliente_cp, cliente_ciudad, cliente_provincia,
      vencimiento, forma_pago, emisor, lead_id, tipo_verifactu)
    values (v_num, v_fecha, trim(p->>'cliente'), coalesce(nullif(p->>'cuenta', ''), 'CDV by JCerezo'), nullif(p->>'concepto', ''), v_tipo, v_base, v_irpf, v_iva,
      'emitida', nullif(p->>'notas', ''), coalesce(array(select jsonb_array_elements_text(p->'venta_ids'))::bigint[], '{}'), nullif(p->>'rectifica_id', '')::bigint,
      true, now(), v_lineas, nullif(p->>'descripcion', ''), nullif(p->>'peticionario', ''), nullif(p->>'cliente_nif', ''), nullif(p->>'cliente_direccion', ''),
      nullif(p->>'cliente_cp', ''), nullif(p->>'cliente_ciudad', ''), nullif(p->>'cliente_provincia', ''),
      coalesce(nullif(p->>'vencimiento', '')::date, v_fecha), coalesce(nullif(p->>'forma_pago', ''), e.forma_pago),
      to_jsonb(e) - 'actualizado' - 'verifactu_activo' - 'qr_activo' - 'qr_url', nullif(p->>'lead_id', '')::bigint,
      case when v_tipo = 'rectificativa' then coalesce(nullif(p->>'tipo_verifactu', ''), 'R4') else 'F1' end)
    returning * into f;
  -- Registro de facturación de alta, encadenado con el anterior (no se envía a la AEAT mientras esté apagado)
  r := erp_nuevo_registro('alta', f, e);
  update public.facturas set hash = r.huella, hash_anterior = r.huella_anterior where id = f.id returning * into f;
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


-- 6. Anular una factura emitida por error (registro de anulación VERI*FACTU).
--    Es para facturas que no debieron expedirse. Si la factura era correcta y hay que corregir importes o datos, se usa una rectificativa.
create or replace function public.erp_anular_factura(p_id bigint, p_motivo text) returns public.facturas
language plpgsql security definer set search_path = public, extensions as $$
declare f public.facturas; e public.erp_emisor; r public.erp_registros;
begin
  if not crm_es_director() or crm_es_lector() then raise exception 'Solo la dirección puede anular facturas.'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Indica el motivo de la anulación.'; end if;
  perform pg_advisory_xact_lock(hashtext('erp_emitir_factura'));
  select * into f from public.facturas where id = p_id for update;
  if not found or not f.emitida_erp then raise exception 'Solo se pueden anular facturas emitidas desde el ERP.'; end if;
  if f.estado = 'anulada' then raise exception 'La factura % ya está anulada.', f.numero; end if;
  if exists (select 1 from public.facturas x where x.rectifica_id = f.id and x.emitida_erp) then
    raise exception 'La factura % ya tiene una rectificativa: no se puede anular.', f.numero;
  end if;
  select * into e from public.erp_emisor where id = 1;
  r := erp_nuevo_registro('anulacion', f, e, p_motivo);
  perform set_config('erp.emitiendo', '1', true);
  update public.facturas set estado = 'anulada', fecha_cobro = null,
      notas = trim(both ' ' from coalesce(notas || ' · ', '') || 'Anulada el ' || to_char(current_date, 'DD/MM/YYYY') || ': ' || trim(p_motivo))
    where id = f.id returning * into f;
  perform set_config('erp.emitiendo', '', true);
  return f;
end $$;
revoke all on function public.erp_anular_factura(bigint, text) from public, anon;
grant execute on function public.erp_anular_factura(bigint, text) to authenticated;

-- 7. Comprobar la cadena: cada huella se recalcula a partir de su texto y debe enlazar con la del registro anterior
create or replace function public.erp_verificar_cadena()
returns table (id bigint, num_serie text, tipo_registro text, huella_ok boolean, enlace_ok boolean, factura_ok boolean)
language sql stable security definer set search_path = public, extensions as $$
  select r.id, r.num_serie, r.tipo_registro,
    upper(encode(digest(convert_to(r.cadena, 'UTF8'), 'sha256'), 'hex')) = r.huella,
    position('&Huella=' || coalesce(lag(r.huella) over w, '') || '&FechaHoraHusoGenRegistro=' in r.cadena) > 0
      and coalesce(r.huella_anterior, '') = coalesce(lag(r.huella) over w, ''),
    exists (select 1 from public.facturas f where f.id = r.factura_id and f.numero = r.num_serie and f.fecha = r.fecha_expedicion)
  from public.erp_registros r
  where crm_es_director() or crm_es_lector()
  window w as (partition by r.nif_emisor order by r.id)
  order by r.id
$$;
revoke all on function public.erp_verificar_cadena() from public, anon;
grant execute on function public.erp_verificar_cadena() to authenticated;

-- 8. Cola de envío: volver a poner en cola un registro rechazado o atascado (solo con VERI*FACTU activo).
--    El envío real lo hará una función del servidor con el certificado; no existe todavía.
create or replace function public.erp_reintentar_envio(p_id bigint) returns public.erp_registros
language plpgsql security definer set search_path = public as $$
declare r public.erp_registros;
begin
  if not crm_es_director() or crm_es_lector() then raise exception 'Solo la dirección puede reintentar envíos.'; end if;
  if not exists (select 1 from public.erp_emisor where id = 1 and verifactu_activo) then raise exception 'VERI*FACTU está apagado: no se envía nada a la AEAT.'; end if;
  update public.erp_registros set estado_envio = 'pendiente' where id = p_id and estado_envio in ('rechazado', 'enviado', 'no_enviado') returning * into r;
  if not found then raise exception 'Ese registro no se puede volver a poner en cola.'; end if;
  return r;
end $$;
revoke all on function public.erp_reintentar_envio(bigint) from public, anon;
grant execute on function public.erp_reintentar_envio(bigint) to authenticated;
