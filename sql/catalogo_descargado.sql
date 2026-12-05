-- Doc 15 (pendiente del doc 24) · Guardar qué versión del catálogo técnico 2026 descargó cada contacto en induvec.com.
-- La web manda p.catalogo = 'tarifa' | 'sin_precios' (las páginas antiguas en caché no lo mandan: no se rechaza nada).
-- Se guarda en crm_leads.extra «Catálogo descargado» y se añade a la nota. Basado en sql/induvec_proyecto_y_borrado_pedidos.sql.
begin;
create or replace function public.induvec_recibir_descarga(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_correo text; v_prod text; v_cat text; v_id bigint; n int;
  v_javi uuid := 'b9974cda-2bbf-40e9-9c83-88d2bf1aef2f'; v_koen uuid := '2a58e7e6-8141-46be-89b6-6f6907dc1e50';
begin
  if p is null or jsonb_typeof(p) <> 'object' or length(p::text) > 5000 then raise exception 'Datos no válidos'; end if;
  v_correo := lower(trim(coalesce(p->>'correo', '')));
  if v_correo !~ '^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$' then raise exception 'Correo no válido'; end if;
  select count(*) into n from crm_leads where origen = 'Descarga catálogo' and creado > now() - interval '1 hour';
  if n >= 30 then raise exception 'Demasiadas descargas seguidas. Inténtelo más tarde'; end if;
  v_prod := left(trim(coalesce(p->>'producto', '')), 200);
  v_cat := case lower(trim(coalesce(p->>'catalogo', ''))) when 'tarifa' then 'Con tarifa de precios' when 'sin_precios' then 'Sin precios' else null end;
  -- ¿ya existe ese contacto? se anota la descarga en su ficha
  select id into v_id from crm_leads where lower(email) = v_correo order by actualizado desc limit 1;
  if v_id is not null then
    insert into crm_actividad (lead_id, autor_id, tipo, texto) values (v_id, v_javi, 'nota', 'Ha descargado el catálogo técnico desde induvec.com'
      || case when v_cat is not null then ' (' || lower(v_cat) || ')' else '' end || case when v_prod <> '' then ' · le interesa: ' || v_prod else '' end);
    update crm_leads set actualizado = now(),
      extra = case when v_cat is not null then coalesce(extra, '{}'::jsonb) || jsonb_build_object('Catálogo descargado', v_cat) else extra end
    where id = v_id;
    return v_id;
  end if;
  insert into crm_leads (proyecto_id, empresa, contacto, email, telefono, etapa, prioridad, origen, closer_id, setter_id, creado_por, extra, proximo_paso, proximo_paso_fecha)
  values ('induvec', coalesce(nullif(left(trim(p->>'empresa'), 160), ''), left(trim(p->>'nombre'), 120), v_correo), nullif(left(trim(p->>'nombre'), 120), ''), v_correo,
          nullif(left(trim(p->>'telefono'), 40), ''), 'Nuevo', 'media', 'Descarga catálogo', v_javi, v_koen, v_javi,
          jsonb_strip_nulls(jsonb_build_object('Origen web', 'Descarga del catálogo técnico', 'Producto de interés', nullif(v_prod, ''), 'Catálogo descargado', v_cat)), 'Llamar: ha descargado el catálogo técnico', current_date)
  returning id into v_id;
  insert into crm_actividad (lead_id, autor_id, tipo, texto) values (v_id, v_javi, 'nota', 'Contacto nuevo desde induvec.com: ha descargado el catálogo técnico'
    || case when v_cat is not null then ' (' || lower(v_cat) || ')' else '' end || case when v_prod <> '' then ' · le interesa: ' || v_prod else '' end);
  return v_id;
end $$;
revoke all on function public.induvec_recibir_descarga(jsonb) from public;
grant execute on function public.induvec_recibir_descarga(jsonb) to anon, authenticated;
commit;
