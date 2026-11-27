-- NAFF — Instalación completa en un solo paso (Supabase → SQL Editor → pegar → Run).
-- Reúne schema.sql, subida-logos.sql, historial.sql y temporada1.sql.
-- Solo crea o cambia objetos naff_* y el bucket "naff": no toca otras tablas de la base.

-- ============================================================
-- NAFF EVENTS — Esquema Supabase (todo con prefijo naff_)
-- Ejecuta en el SQL Editor del proyecto de NAFF, en este orden:
-- schema.sql, subida-logos.sql, historial.sql
-- ============================================================

-- ── Extensiones ─────────────────────────────────────────────
create extension if not exists "pgcrypto";

-- ── Tabla de configuración general ──────────────────────────
create table if not exists naff_settings (
  id         integer primary key default 1,
  tournament jsonb    not null default '{}',
  links      jsonb    not null default '{}',
  prizes     jsonb    not null default '[]',
  constraint single_row check (id = 1)
);
insert into naff_settings(id) values(1) on conflict do nothing;

-- ── Staff ────────────────────────────────────────────────────
create table if not exists naff_staff_users (
  id           uuid    primary key default gen_random_uuid(),
  username     text    not null unique,
  display_name text,
  password_hash text   not null,
  role         text    not null default 'editor' check (role in ('editor','admin')),
  created_at   timestamptz not null default now()
);

create table if not exists naff_staff_sessions (
  token      text        primary key,
  user_id    uuid        not null references naff_staff_users(id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '7 days'),
  created_at timestamptz not null default now()
);

-- ── Cronograma ───────────────────────────────────────────────
create table if not exists naff_schedule (
  id         uuid        primary key default gen_random_uuid(),
  phase      text        not null,
  group_name text        not null default '',
  date       date,
  time       text,
  rooms      integer     not null default 1,
  status     text        not null default 'proximo' check (status in ('proximo','envivo','finalizado')),
  visible    boolean     not null default false,
  note       text        not null default '',
  position   integer     not null default 0
);

-- ── Grupos de resultados ─────────────────────────────────────
create table if not exists naff_result_groups (
  id         uuid        primary key default gen_random_uuid(),
  phase      text        not null,
  title      text        not null,
  kind       text        not null default 'grupo' check (kind in ('grupo','general')),
  qualify    integer     not null default 0,
  position   integer     not null default 0,
  updated_at timestamptz
);

-- ── Filas de resultados (kills + P.P + sanciones) ────────────
create table if not exists naff_result_rows (
  id         uuid    primary key default gen_random_uuid(),
  group_id   uuid    not null references naff_result_groups(id) on delete cascade,
  team       text    not null default '',
  kills      integer not null default 0,
  placement  integer not null default 0,
  penalty    integer not null default 0,
  booyahs    integer not null default 0,
  last_pos   integer not null default 0,   -- puesto en la última partida (desempate; 0 = sin dato)
  position   integer not null default 0
);
-- Bases creadas con una versión anterior:
alter table naff_result_rows add column if not exists booyahs  integer not null default 0;
alter table naff_result_rows add column if not exists last_pos integer not null default 0;

-- ── Sponsors ─────────────────────────────────────────────────
create table if not exists naff_sponsors (
  id         uuid    primary key default gen_random_uuid(),
  name       text    not null default '',
  logo_url   text    not null default '',
  url        text    not null default '',
  position   integer not null default 0
);

-- ============================================================
-- RLS (Row Level Security) — lectura pública, escritura solo staff
-- ============================================================
alter table naff_settings      enable row level security;
alter table naff_staff_users   enable row level security;
alter table naff_staff_sessions enable row level security;
alter table naff_schedule      enable row level security;
alter table naff_result_groups enable row level security;
alter table naff_result_rows   enable row level security;
alter table naff_sponsors      enable row level security;

-- Lectura pública
grant select on naff_settings, naff_schedule, naff_result_groups, naff_result_rows, naff_sponsors to anon, authenticated;
drop policy if exists "naff_read_settings" on naff_settings;
create policy "naff_read_settings" on naff_settings      for select using (true);
drop policy if exists "naff_read_schedule" on naff_schedule;
create policy "naff_read_schedule" on naff_schedule      for select using (visible = true);
drop policy if exists "naff_read_result_groups" on naff_result_groups;
create policy "naff_read_result_groups" on naff_result_groups for select using (true);
drop policy if exists "naff_read_result_rows" on naff_result_rows;
create policy "naff_read_result_rows" on naff_result_rows   for select using (true);
drop policy if exists "naff_read_sponsors" on naff_sponsors;
create policy "naff_read_sponsors" on naff_sponsors      for select using (true);

-- ============================================================
-- Funciones de staff (autenticación + CRUD)
-- ============================================================

-- Borra versiones anteriores de las funciones de NAFF (solo naff_*; las
-- de otros proyectos en la misma base no se tocan).
drop function if exists naff_staff_login(text, text);
drop function if exists naff_staff_me(text);
drop function if exists naff_staff_logout(text);
drop function if exists naff_staff_schedule(text);
drop function if exists naff_staff_save(text, jsonb);
drop function if exists naff_staff_create_user(text, text, text, text, text);
drop function if exists naff_staff_list_users(text);
drop function if exists naff_staff_update_user(text, uuid, text, text);
drop function if exists naff_staff_delete_user(text, uuid);
drop function if exists naff_staff_change_password(text, text, text);
drop function if exists naff_cleanup_sessions();

-- ── Login ────────────────────────────────────────────────────
create or replace function naff_staff_login(p_username text, p_password text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare
  v_user naff_staff_users;
  v_token text;
begin
  select * into v_user from naff_staff_users where username = lower(trim(p_username));
  -- "is distinct from": con una clave NULL, "<>" daría NULL y dejaría entrar.
  if not found or p_password is null or v_user.password_hash is distinct from crypt(p_password, v_user.password_hash) then
    raise exception 'Usuario o clave incorrectos';
  end if;
  v_token := encode(gen_random_bytes(32), 'hex');
  insert into naff_staff_sessions(token, user_id) values(v_token, v_user.id);
  return json_build_object('token', v_token, 'user', json_build_object(
    'id', v_user.id, 'username', v_user.username,
    'display_name', v_user.display_name, 'role', v_user.role
  ));
end;
$$;

-- ── Verificar sesión ─────────────────────────────────────────
create or replace function naff_staff_me(p_token text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare
  v_user naff_staff_users;
begin
  select u.* into v_user
  from naff_staff_sessions s join naff_staff_users u on s.user_id = u.id
  where s.token = p_token and s.expires_at > now();
  if not found then raise exception 'Sesión vencida. Inicia sesión de nuevo.'; end if;
  return json_build_object(
    'id', v_user.id, 'username', v_user.username,
    'display_name', v_user.display_name, 'role', v_user.role
  );
end;
$$;

-- ── Logout ───────────────────────────────────────────────────
create or replace function naff_staff_logout(p_token text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  delete from naff_staff_sessions where token = p_token;
end;
$$;

-- ── Obtener cronograma (incluye fechas ocultas para el admin) ─
create or replace function naff_staff_schedule(p_token text)
returns setof naff_schedule language plpgsql security definer set search_path = public, extensions as $$
begin
  perform naff_staff_me(p_token);
  return query select * from naff_schedule order by position;
end;
$$;

-- ── Guardar todo ─────────────────────────────────────────────
create or replace function naff_staff_save(p_token text, p_data jsonb)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  v_user json;
  v_touched uuid[];
  v_g jsonb;
  v_r jsonb;
  v_m jsonb;
  v_s jsonb;
  i integer;
begin
  v_user := naff_staff_me(p_token);

  -- settings
  update naff_settings set
    tournament = coalesce(p_data->'tournament', '{}'),
    links      = coalesce(p_data->'links', '{}'),
    prizes     = coalesce(p_data->'prizes', '[]')
  where id = 1;

  -- schedule
  -- Reemplazo completo intencional; pg-safeupdate exige un WHERE explícito.
  delete from naff_schedule where id is not null;
  i := 0;
  for v_m in select * from jsonb_array_elements(coalesce(p_data->'schedule','[]')) loop
    insert into naff_schedule(id, phase, group_name, date, time, rooms, status, visible, note, position)
    values (
      (v_m->>'id')::uuid,
      v_m->>'phase',
      coalesce(v_m->>'group', ''),
      nullif(v_m->>'date','')::date,
      nullif(v_m->>'time',''),
      coalesce((v_m->>'rooms')::integer, 1),
      coalesce(v_m->>'status','proximo'),
      coalesce((v_m->>'visible')::boolean, false),
      coalesce(v_m->>'note',''),
      i
    );
    i := i + 1;
  end loop;

  -- touched group ids
  select array_agg(x::uuid) into v_touched
  from jsonb_array_elements_text(coalesce(p_data->'touched','[]')) x;

  -- result groups & rows (only touched groups get rows updated)
  i := 0;
  for v_g in select * from jsonb_array_elements(coalesce(p_data->'results','[]')) loop
    insert into naff_result_groups(id, phase, title, kind, qualify, position, updated_at)
    values (
      (v_g->>'id')::uuid,
      v_g->>'phase',
      coalesce(v_g->>'title',''),
      coalesce(v_g->>'kind','grupo'),
      coalesce((v_g->>'qualify')::integer, 0),
      i,
      case when (v_g->>'id')::uuid = any(v_touched) then now() else null end
    )
    on conflict(id) do update set
      phase      = excluded.phase,
      title      = excluded.title,
      kind       = excluded.kind,
      qualify    = excluded.qualify,
      position   = excluded.position,
      updated_at = case when (v_g->>'id')::uuid = any(v_touched) then now() else naff_result_groups.updated_at end;

    if (v_g->>'id')::uuid = any(v_touched) then
      delete from naff_result_rows where group_id = (v_g->>'id')::uuid;
      declare j integer := 0;
      begin
        for v_r in select * from jsonb_array_elements(coalesce(v_g->'rows','[]')) loop
          insert into naff_result_rows(id, group_id, team, kills, placement, penalty, booyahs, last_pos, position)
          values (
            (v_r->>'id')::uuid,
            (v_g->>'id')::uuid,
            coalesce(v_r->>'team',''),
            coalesce((v_r->>'kills')::integer, 0),
            coalesce((v_r->>'placement')::integer, 0),
            coalesce((v_r->>'penalty')::integer, 0),
            coalesce((v_r->>'booyahs')::integer, 0),
            coalesce((v_r->>'lastPos')::integer, 0),
            j
          );
          j := j + 1;
        end loop;
      end;
    end if;

    i := i + 1;
  end loop;

  -- remove groups no longer in the list
  delete from naff_result_groups
  where id not in (
    select (x->>'id')::uuid
    from jsonb_array_elements(coalesce(p_data->'results','[]')) x
  );

  -- sponsors
  delete from naff_sponsors where id is not null;
  i := 0;
  for v_s in select * from jsonb_array_elements(coalesce(p_data->'sponsors','[]')) loop
    if coalesce(v_s->>'name','') <> '' or coalesce(v_s->>'logo_url', v_s->>'logo', '') <> '' then
      insert into naff_sponsors(id, name, logo_url, url, position)
      values (
        (v_s->>'id')::uuid,
        coalesce(v_s->>'name',''),
        coalesce(v_s->>'logo_url', v_s->>'logo', ''),
        coalesce(v_s->>'url',''),
        i
      );
    end if;
    i := i + 1;
  end loop;

end;
$$;

-- ── Gestión de usuarios ──────────────────────────────────────
create or replace function naff_staff_create_user(
  p_token text, p_username text, p_password text,
  p_display_name text default null, p_role text default 'editor'
) returns json language plpgsql security definer set search_path = public, extensions as $$
declare
  v_me json;
  v_user naff_staff_users;
begin
  v_me := naff_staff_me(p_token);
  if v_me->>'role' <> 'admin' then raise exception 'Solo los admins pueden crear usuarios'; end if;
  if length(p_password) < 6 then raise exception 'La clave debe tener al menos 6 caracteres'; end if;
  insert into naff_staff_users(username, display_name, password_hash, role)
  values(lower(trim(p_username)), p_display_name, crypt(p_password, gen_salt('bf')), p_role)
  returning * into v_user;
  return json_build_object('id', v_user.id, 'username', v_user.username);
end;
$$;

create or replace function naff_staff_list_users(p_token text)
returns json language plpgsql security definer set search_path = public, extensions as $$
begin
  perform naff_staff_me(p_token);
  return (select json_agg(json_build_object(
    'id', id, 'username', username, 'display_name', display_name,
    'role', role, 'created_at', created_at
  ) order by created_at) from naff_staff_users);
end;
$$;

create or replace function naff_staff_update_user(
  p_token text, p_id uuid, p_role text, p_password text default null
) returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_me json;
begin
  v_me := naff_staff_me(p_token);
  if v_me->>'role' <> 'admin' then raise exception 'Solo los admins pueden modificar usuarios'; end if;
  if p_password is not null then
    if length(p_password) < 6 then raise exception 'La clave debe tener al menos 6 caracteres'; end if;
    update naff_staff_users set role = p_role, password_hash = crypt(p_password, gen_salt('bf')) where id = p_id;
    delete from naff_staff_sessions where user_id = p_id and token <> p_token;
  else
    update naff_staff_users set role = p_role where id = p_id;
  end if;
end;
$$;

create or replace function naff_staff_delete_user(p_token text, p_id uuid)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_me json;
begin
  v_me := naff_staff_me(p_token);
  if v_me->>'role' <> 'admin' then raise exception 'Solo los admins pueden eliminar usuarios'; end if;
  if (v_me->>'id')::uuid = p_id then raise exception 'No puedes eliminarte a ti mismo'; end if;
  delete from naff_staff_users where id = p_id;
end;
$$;

create or replace function naff_staff_change_password(p_token text, p_old text, p_new text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  v_user naff_staff_users;
  v_user_id uuid;
begin
  select user_id into v_user_id from naff_staff_sessions where token = p_token and expires_at > now();
  if not found then raise exception 'Sesión vencida'; end if;
  select * into v_user from naff_staff_users where id = v_user_id;
  if p_old is null or v_user.password_hash is distinct from crypt(p_old, v_user.password_hash) then
    raise exception 'Clave actual incorrecta';
  end if;
  if p_new is null or length(p_new) < 6 then raise exception 'La nueva clave debe tener al menos 6 caracteres'; end if;
  update naff_staff_users set password_hash = crypt(p_new, gen_salt('bf')) where id = v_user_id;
  delete from naff_staff_sessions where user_id = v_user_id and token <> p_token;
end;
$$;

-- ── Limpiar sesiones vencidas (cron opcional) ─────────────────
create or replace function naff_cleanup_sessions()
returns void language sql security definer set search_path = public, extensions as $$
  delete from naff_staff_sessions where expires_at < now();
$$;

-- ============================================================
-- Storage: imágenes del admin (logos de sponsors y póster)
-- El bucket, los permisos de subida y sus políticas están en
-- supabase/subida-logos.sql — ejecútalo después de este archivo.
-- ============================================================

-- ============================================================
-- Primer usuario admin (cambia la clave luego desde el panel)
-- ============================================================
-- insert into naff_staff_users(username, display_name, password_hash, role)
-- values('admin', 'Admin', crypt('cambia_esta_clave', gen_salt('bf')), 'admin');

-- ============================================================
-- NAFF — Subida de logos/póster desde el admin a Storage
-- (sin Edge Function y sin base64). Ejecutar en el SQL Editor.
-- Se puede ejecutar varias veces. Solo toca objetos naff_* y el
-- bucket "naff"; no afecta a otros proyectos.
--
-- Cómo funciona:
--   1. El admin (con sesión de staff) pide un "permiso" de subida:
--      naff_staff_upload_ticket() valida el token y reserva una ruta
--      aleatoria (sponsors/<uuid>.webp) válida por 10 minutos.
--   2. El navegador sube el archivo a esa ruta exacta. La política de
--      Storage solo deja subir a rutas reservadas y sin sobrescribir.
--   3. En la base de datos se guarda solo el enlace público.
-- ============================================================

-- Bucket público (lectura libre, máx. 2 MB, solo imágenes)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('naff', 'naff', true, 2097152, array['image/webp','image/png','image/jpeg'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Permisos de subida (solo accesibles vía funciones security definer)
create table if not exists naff_upload_tickets (
  path       text        primary key,
  expires_at timestamptz not null default (now() + interval '10 minutes')
);
alter table naff_upload_tickets enable row level security;

create or replace function naff_staff_upload_ticket(p_token text, p_folder text, p_ext text)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare v_path text;
begin
  perform naff_staff_me(p_token);
  if p_folder not in ('sponsors', 'hero', 'welcome') then raise exception 'Carpeta no válida'; end if;
  if p_ext not in ('webp', 'png', 'jpg') then raise exception 'Formato no permitido'; end if;
  delete from naff_upload_tickets where expires_at < now();
  v_path := p_folder || '/' || gen_random_uuid()::text || '.' || p_ext;
  insert into naff_upload_tickets(path) values (v_path);
  return v_path;
end;
$$;

create or replace function naff_upload_allowed(p_bucket text, p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select p_bucket = 'naff'
     and exists (select 1 from naff_upload_tickets where path = p_name and expires_at > now());
$$;

-- Subir: solo a una ruta reservada por el staff
drop policy if exists "naff_upload_with_ticket" on storage.objects;
create policy "naff_upload_with_ticket" on storage.objects
  for insert to anon, authenticated
  with check (naff_upload_allowed(bucket_id, name));

-- Leer metadatos del bucket naff (las imágenes ya son públicas;
-- Storage lo necesita para responder a la subida)
drop policy if exists "naff_read_naff" on storage.objects;
create policy "naff_read_naff" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'naff');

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

-- NAFF LEAGUE · Temporada 1: datos iniciales. Ejecutar DESPUÉS de schema.sql.
-- Solo rellena lo que esté vacío: no pisa cambios hechos desde el panel.

update naff_settings set
  tournament = $naff${"name": "NAFF LEAGUE", "tagline": "#GoNaff", "game": "FREE FIRE", "year": "2026", "server": "RD", "platform": "Solo dispositivos móviles", "teams": 144, "groups": 12, "prizePool": "350 USD", "intro": "NAFF EVENTS nace en República Dominicana para llevar la escena gamer al siguiente nivel. Diseñamos, producimos y transmitimos competencias y eventos donde cada partida se vive como una gran final: escenario, luces, casters, overlays y comunidad.", "heroImage": "assets/logo.png", "state": "abierto", "teamsPerGroup": 12, "notice": "", "rulesText": "Todos los jugadores deberán contar con un nivel mínimo de cuenta 20.\nEl torneo se jugará exclusivamente desde dispositivos móviles. Queda prohibido el uso de emuladores.\nLos equipos deberán respetar las casillas asignadas por la organización.\nEs obligatorio activar la repetición de partida.\nVálido todo lo que proporciona el juego.\nLos equipos deberán contar con la cantidad de jugadores y TAG correspondiente en cada fase.", "prohibitedText": "Uso de hacks o bugs.\nUso de emuladores, incluso mediante bypass.\nHacer team para beneficiar a alguno de los equipos.\nOfensas, faltas de respeto o comportamientos tóxicos hacia el staff.\nEl uso de emuladores llevará el veto del jugador y del equipo.\nLas faltas de respeto podrán ocasionar descalificación y veto.", "rulesNote": "La organización no se hace responsable de los jugadores que no ingresen a la sala. Los equipos deben verificar que sus jugadores estén presentes antes del inicio de partida.", "season": "1", "tagText": "Fase de octavos y cuartos: libre TAG.\nEn semifinal será obligatorio contar con un mínimo de 2/4 TAG.\nEn la final será obligatorio contar con 3/4 TAG.\nTodo jugador deberá estar registrado correctamente en la ficha del equipo.\nSe permite la participación de un jugador FFWS siempre que esté registrado y juegue desde la fase de octavos.\nLos jugadores FFWS que no estén registrados no podrán participar en las siguientes fases; de lo contrario se descontarán puntos.", "sanctionsIntro": "Se descontarán 5 puntos por sala/jugador por cada una de las siguientes infracciones:", "sanctionsText": "Contar con tres o menos jugadores en Discord.\nUtilizar jugadores que no estén en la ficha oficial.\nIncumplir con los requisitos de TAG.\nPresentarse en una casilla con tres o menos jugadores.\nSpam en chat de sala.", "formatText": "Octavos de final: 144 equipos, 12 grupos. Clasifican 64 equipos por tabla general.\nCuartos de final: 96 equipos, 8 grupos. Clasifican 38 equipos por tabla general.\nSemifinal: 48 equipos, 4 grupos. Clasifican 12 equipos por tabla general.\nFinal: 12 equipos, 1 grupo. Esta etapa consta de una jornada, top 3 ganadores.", "pointsText": "12, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 0", "tiebreakText": "Mayor cantidad de Booyahs.\nMayor cantidad de kills.\nMejor posición en la última partida.", "welcomeImage": "", "sections": {"calendario": true, "resultados": true, "formato": true, "info": true, "bienvenida": true, "comunidad": true, "sponsors": true, "reglamento": true, "historial": true}}$naff$::jsonb,
  links      = $naff${"instagram": "https://www.instagram.com/eventos.naff/", "instagramHandle": "@eventos.naff", "infoGroup": "https://wa.me/18094459689", "infoGroupLabel": "WhatsApp NAFF", "discord": "", "registration": "https://wa.me/18094459689"}$naff$::jsonb,
  prizes     = $naff$[{"place": "1° Lugar", "amount": "TBD"}, {"place": "2° Lugar", "amount": "TBD"}, {"place": "3° Lugar", "amount": "TBD"}]$naff$::jsonb
where id = 1 and tournament = '{}'::jsonb;

-- Hora de República Dominicana (Colombia + 1).
insert into naff_schedule (phase, group_name, date, time, rooms, status, visible, position)
select v.phase, v.group_name, v.date::date, v.time, v.rooms, v.status, v.visible, v.position
from (values
  ('Octavos de final', 'Grupo 1', '2026-12-01', '18:00', 2, 'proximo', true, 0),
  ('Octavos de final', 'Grupo 2', '2026-12-01', '18:00', 2, 'proximo', true, 1),
  ('Octavos de final', 'Grupo 3', '2026-12-01', '19:00', 2, 'proximo', true, 2),
  ('Octavos de final', 'Grupo 4', '2026-12-01', '19:00', 2, 'proximo', true, 3),
  ('Octavos de final', 'Grupo 5', '2026-12-01', '20:00', 2, 'proximo', true, 4),
  ('Octavos de final', 'Grupo 6', '2026-12-01', '20:00', 2, 'proximo', true, 5),
  ('Octavos de final', 'Grupo 7', '2026-12-03', '18:00', 2, 'proximo', true, 6),
  ('Octavos de final', 'Grupo 8', '2026-12-03', '18:00', 2, 'proximo', true, 7),
  ('Octavos de final', 'Grupo 9', '2026-12-03', '19:00', 2, 'proximo', true, 8),
  ('Octavos de final', 'Grupo 10', '2026-12-03', '19:00', 2, 'proximo', true, 9),
  ('Octavos de final', 'Grupo 11', '2026-12-03', '20:00', 2, 'proximo', true, 10),
  ('Octavos de final', 'Grupo 12', '2026-12-03', '20:00', 2, 'proximo', true, 11),
  ('Cuartos de final', 'Grupo 1', '2026-12-08', '18:00', 3, 'proximo', true, 12),
  ('Cuartos de final', 'Grupo 2', '2026-12-08', '20:00', 3, 'proximo', true, 13),
  ('Cuartos de final', 'Grupo 3', '2026-12-08', '22:00', 3, 'proximo', true, 14),
  ('Cuartos de final', 'Grupo 4', '2026-12-09', '18:00', 3, 'proximo', true, 15),
  ('Cuartos de final', 'Grupo 5', '2026-12-09', '20:00', 3, 'proximo', true, 16),
  ('Cuartos de final', 'Grupo 6', '2026-12-09', '22:00', 3, 'proximo', true, 17),
  ('Cuartos de final', 'Grupo 7', '2026-12-11', '18:00', 3, 'proximo', true, 18),
  ('Cuartos de final', 'Grupo 8', '2026-12-11', '20:00', 3, 'proximo', true, 19),
  ('Semifinal', 'Grupo 1', '2026-12-15', '18:00', 4, 'proximo', true, 20),
  ('Semifinal', 'Grupo 2', '2026-12-15', '20:00', 4, 'proximo', true, 21),
  ('Semifinal', 'Grupo 3', '2026-12-15', '22:00', 4, 'proximo', true, 22),
  ('Final', 'Final', '2026-12-18', '18:00', 5, 'proximo', true, 23)
) as v(phase, group_name, date, time, rooms, status, visible, position)
where not exists (select 1 from naff_schedule);

-- ── Primer administrador ─────────────────────────────────────
-- Después de lo anterior: quita los guiones, escribe tu clave y ejecuta solo esto.
-- insert into naff_staff_users(username, display_name, password_hash, role)
-- values ('admin', 'Admin', extensions.crypt('PON_AQUI_TU_CLAVE', extensions.gen_salt('bf')), 'admin');
notify pgrst, 'reload schema';
