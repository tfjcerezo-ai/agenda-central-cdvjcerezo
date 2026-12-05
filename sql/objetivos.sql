-- Doc 24, A5 · Objetivos comerciales (semana, mes, trimestre) por empresa, proyecto y comercial.
-- Solo el director los ve y los marca. La función informe-semanal los lee con la clave de servicio.
create table if not exists crm_objetivos (
  id bigserial primary key,
  periodo text not null check (periodo in ('semana', 'mes', 'trimestre')),
  inicio date not null,                       -- primer día del periodo (lunes, día 1 del mes o del trimestre)
  proyecto text not null default 'todos',     -- 'todos', id de proyecto o 'cuenta:<nombre>'
  comercial text not null default 'todos',    -- 'todos' o id del perfil (uuid en texto)
  indicador text not null,                    -- clave del informe: tocadosN, nuevos, c1, c2, c3, llN, reuniones, pzN, pzImp, ganN, ganImp
  valor numeric not null check (valor >= 0),
  actualizado timestamptz not null default now(),
  actualizado_por uuid default auth.uid(),
  unique (periodo, inicio, proyecto, comercial, indicador)
);
alter table crm_objetivos enable row level security;
drop policy if exists "objetivos_director" on crm_objetivos;
create policy "objetivos_director" on crm_objetivos for all using (crm_es_director()) with check (crm_es_director());
