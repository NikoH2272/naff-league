-- Historial de torneos finalizados. Ejecutar completo en el SQL Editor
-- DESPUÉS de schema.sql. Solo crea objetos naff_*; no borra datos.

begin;

create table if not exists naff_history (
  id          uuid        primary key default gen_random_uuid(),
  slug        text        not null unique,
  title       text        not null,
  champion    text        not null default '',
  finished_at timestamptz not null default now(),
  saved_by    text        not null default '',
  snapshot    jsonb       not null
);

alter table naff_history enable row level security;
drop policy if exists "naff_read_history" on naff_history;
create policy "naff_read_history" on naff_history for select using (true);
-- Sin políticas de escritura: solo las funciones de staff modifican la tabla.
-- saved_by queda fuera de la lectura pública.
revoke all on naff_history from anon, authenticated;
grant select (id, slug, title, champion, finished_at, snapshot) on naff_history to anon, authenticated;

create or replace function naff_staff_archive(p_token text, p_title text, p_champion text default '')
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  v_me json;
  v_title text := trim(coalesce(p_title, ''));
  v_slug text;
  v_snapshot jsonb;
begin
  v_me := naff_staff_me(p_token);
  if length(v_title) < 3 then raise exception 'Escribe un nombre de al menos 3 letras'; end if;
  if not exists (select 1 from naff_result_rows where trim(team) <> '') then
    raise exception 'No hay equipos en los resultados: no hay nada que guardar';
  end if;

  update naff_settings
  set tournament = jsonb_set(tournament, '{state}', '"finalizado"')
  where id = 1;

  select jsonb_build_object(
    'tournament', s.tournament,
    'prizes', s.prizes,
    'schedule', coalesce((
      select jsonb_agg(jsonb_build_object(
        'phase', m.phase, 'group', m.group_name, 'date', m.date, 'time', m.time, 'status', m.status
      ) order by m.position)
      from naff_schedule m where m.visible), '[]'::jsonb),
    'results', coalesce((
      select jsonb_agg(jsonb_build_object(
        'phase', g.phase, 'title', g.title, 'kind', g.kind, 'qualify', g.qualify,
        'rows', coalesce((
          select jsonb_agg(jsonb_build_object(
            'team', r.team, 'kills', r.kills, 'placement', r.placement, 'penalty', r.penalty,
            'booyahs', r.booyahs, 'lastPos', r.last_pos
          ) order by r.position)
          from naff_result_rows r where r.group_id = g.id and trim(r.team) <> ''), '[]'::jsonb)
      ) order by g.position)
      from naff_result_groups g), '[]'::jsonb),
    'sponsors', coalesce((
      select jsonb_agg(jsonb_build_object('name', p.name, 'logo', p.logo_url, 'url', p.url) order by p.position)
      from naff_sponsors p), '[]'::jsonb)
  ) into v_snapshot
  from naff_settings s where s.id = 1;

  -- "NAFF CUP" → "naff-cup-1a2b3c"
  v_slug := trim(both '-' from regexp_replace(
      lower(translate(v_title, 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun')), '[^a-z0-9]+', '-', 'g'))
    || '-' || encode(gen_random_bytes(3), 'hex');
  v_slug := trim(both '-' from v_slug);

  insert into naff_history(slug, title, champion, saved_by, snapshot)
  values (v_slug, v_title, coalesce(p_champion, ''), v_me->>'username', v_snapshot);

  return v_slug;
end;
$$;

create or replace function naff_staff_delete_history(p_token text, p_id uuid)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_me json;
begin
  v_me := naff_staff_me(p_token);
  if v_me->>'role' <> 'admin' then raise exception 'Solo los admins pueden borrar el historial'; end if;
  delete from naff_history where id = p_id;
end;
$$;

notify pgrst, 'reload schema';

commit;
