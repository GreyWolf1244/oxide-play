-- Graphite cloud: accounts, teams, invites, synced notebook items, image storage.
-- Supabase project "graphite" (ref ysybxhlsmilfhhdjgtbo). Safe to re-run.

create extension if not exists pgcrypto;

-- ---------- profiles ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default '',
  email text not null default '',
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, name, email)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), split_part(new.email, '@', 1)), coalesce(new.email, ''))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.handle_user_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end $$;
drop trigger if exists on_auth_user_email on auth.users;
create trigger on_auth_user_email after update of email on auth.users for each row execute function public.handle_user_email();

-- ---------- teams ----------
create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  number text not null default '' check (length(number) <= 20),
  created_by uuid references auth.users on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.team_members (
  team_id uuid not null references public.teams on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','member','viewer')),
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index if not exists team_members_user on public.team_members(user_id);

create table if not exists public.team_invites (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams on delete cascade,
  code text not null unique,
  email text,                       -- null = shareable link/code; set = invite for that address
  role text not null default 'member' check (role in ('admin','member','viewer')),
  created_by uuid references auth.users on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  revoked boolean not null default false,
  uses int not null default 0
);
create index if not exists team_invites_team on public.team_invites(team_id);
create index if not exists team_invites_email on public.team_invites(lower(email));

-- membership helpers (security definer so policies don't recurse)
create or replace function public.team_role(t uuid) returns text
language sql stable security definer set search_path = public as $$
  select role from public.team_members where team_id = t and user_id = auth.uid()
$$;
create or replace function public.is_member(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.team_members where team_id = t and user_id = auth.uid())
$$;
create or replace function public.can_write(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.team_members where team_id = t and user_id = auth.uid() and role in ('owner','admin','member'))
$$;
create or replace function public.is_admin(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.team_members where team_id = t and user_id = auth.uid() and role in ('owner','admin'))
$$;
create or replace function public.shares_team(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.team_members a join public.team_members b on a.team_id = b.team_id
                where a.user_id = auth.uid() and b.user_id = other)
$$;

alter table public.profiles enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.team_invites enable row level security;

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using (id = auth.uid() or public.shares_team(id));
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists teams_read on public.teams;
create policy teams_read on public.teams for select to authenticated using (public.is_member(id));
drop policy if exists teams_update on public.teams;
create policy teams_update on public.teams for update to authenticated using (public.is_admin(id)) with check (public.is_admin(id));
-- create / delete go through functions below

drop policy if exists members_read on public.team_members;
create policy members_read on public.team_members for select to authenticated using (public.is_member(team_id));
-- membership changes go through functions below

drop policy if exists invites_read on public.team_invites;
create policy invites_read on public.team_invites for select to authenticated using (public.is_admin(team_id));

-- ---------- team functions ----------
create or replace function public.gen_code() returns text language sql volatile as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '') from generate_series(1, 8)
$$;

create or replace function public.create_team(p_name text, p_number text) returns uuid
language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into teams(name, number, created_by) values (trim(p_name), upper(trim(coalesce(p_number, ''))), auth.uid()) returning id into t;
  insert into team_members(team_id, user_id, role) values (t, auth.uid(), 'owner');
  insert into team_invites(team_id, code, role, created_by) values (t, gen_code(), 'member', auth.uid());
  return t;
end $$;

create or replace function public.delete_team(p_team uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.team_role(p_team) is distinct from 'owner' then raise exception 'Only an owner can delete the team'; end if;
  begin
    perform set_config('storage.allow_delete_query', 'true', true);
    delete from storage.objects o using public.items i
      where i.team_id = p_team and i.kind = 'asset' and o.bucket_id = 'graphite' and o.name = i.data->>'path';
  exception when others then null; -- if Storage refuses SQL deletes, the files are left for cleanup
  end;
  delete from items where team_id = p_team;
  delete from teams where id = p_team;
end $$;

create or replace function public.create_invite(p_team uuid, p_email text default null, p_role text default 'member', p_days int default 7) returns public.team_invites
language plpgsql security definer set search_path = public as $$
declare r team_invites;
begin
  if not public.is_admin(p_team) then raise exception 'Only owners and admins can invite'; end if;
  if p_role not in ('admin','member','viewer') then raise exception 'Bad role'; end if;
  if p_role = 'admin' and public.team_role(p_team) <> 'owner' then raise exception 'Only an owner can invite admins'; end if;
  if p_email is not null and exists(select 1 from team_members m join profiles p on p.id = m.user_id where m.team_id = p_team and lower(p.email) = lower(trim(p_email))) then
    raise exception 'That person is already on the team';
  end if;
  insert into team_invites(team_id, code, email, role, created_by, expires_at)
    values (p_team, gen_code(), nullif(lower(trim(coalesce(p_email, ''))), ''), p_role, auth.uid(), now() + make_interval(days => greatest(1, least(coalesce(p_days, 7), 30))))
    returning * into r;
  return r;
end $$;

-- new shareable link: revokes the team's active link invites, makes a fresh one
create or replace function public.regenerate_link(p_team uuid, p_role text default 'member', p_days int default 7) returns public.team_invites
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin(p_team) then raise exception 'Only owners and admins can do that'; end if;
  update team_invites set revoked = true where team_id = p_team and email is null and not revoked;
  return public.create_invite(p_team, null, p_role, p_days);
end $$;

create or replace function public.revoke_invite(p_invite uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  select team_id into t from team_invites where id = p_invite;
  if t is null or not public.is_admin(t) then raise exception 'Not allowed'; end if;
  update team_invites set revoked = true where id = p_invite;
end $$;

-- what a join link points at (works signed out, shows only the team's name/number)
create or replace function public.invite_info(p_code text) returns table(team_name text, team_number text, role text, valid boolean, reason text)
language plpgsql stable security definer set search_path = public as $$
declare i team_invites; t teams;
begin
  select * into i from team_invites where code = upper(trim(p_code));
  if not found then return query select null::text, null::text, null::text, false, 'This invite code doesn''t exist.'; return; end if;
  select * into t from teams where id = i.team_id;
  if i.revoked then return query select t.name, t.number, i.role, false, 'This invite was turned off by the team.'; return; end if;
  if i.expires_at < now() then return query select t.name, t.number, i.role, false, 'This invite has expired. Ask for a new link.'; return; end if;
  return query select t.name, t.number, i.role, true, null::text;
end $$;

create or replace function public.join_with_code(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare i team_invites; em text := lower(coalesce(auth.jwt()->>'email', ''));
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into i from team_invites where code = upper(trim(p_code)) for update;
  if not found then raise exception 'This invite code doesn''t exist.'; end if;
  if i.revoked then raise exception 'This invite was turned off by the team.'; end if;
  if i.expires_at < now() then raise exception 'This invite has expired. Ask for a new link.'; end if;
  if i.email is not null and i.email <> em then raise exception 'This invite is for a different email address.'; end if;
  if not exists(select 1 from team_members where team_id = i.team_id and user_id = auth.uid()) then
    insert into team_members(team_id, user_id, role) values (i.team_id, auth.uid(), i.role);
    update team_invites set uses = uses + 1, revoked = (email is not null) where id = i.id;
  end if;
  return i.team_id;
end $$;

-- invites addressed to my email that I haven't answered
create or replace function public.my_invites() returns table(id uuid, code text, team_id uuid, team_name text, team_number text, role text, invited_by text, expires_at timestamptz)
language sql stable security definer set search_path = public as $$
  select i.id, i.code, t.id, t.name, t.number, i.role, coalesce(p.name, ''), i.expires_at
  from team_invites i join teams t on t.id = i.team_id left join profiles p on p.id = i.created_by
  where i.email = lower(coalesce(auth.jwt()->>'email', '')) and i.email <> '' and not i.revoked and i.expires_at > now()
    and not exists(select 1 from team_members m where m.team_id = i.team_id and m.user_id = auth.uid())
$$;

create or replace function public.decline_invite(p_invite uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update team_invites set revoked = true where id = p_invite and email = lower(coalesce(auth.jwt()->>'email', ''));
end $$;

create or replace function public.set_member_role(p_team uuid, p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.team_role(p_team); cur text;
begin
  select role into cur from team_members where team_id = p_team and user_id = p_user;
  if cur is null then raise exception 'Not on this team'; end if;
  if p_role not in ('owner','admin','member','viewer') then raise exception 'Bad role'; end if;
  if me = 'owner' then null;
  elsif me = 'admin' and cur in ('member','viewer') and p_role in ('member','viewer') then null;
  else raise exception 'You can''t change that person''s role'; end if;
  if cur = 'owner' and p_role <> 'owner' and (select count(*) from team_members where team_id = p_team and role = 'owner') = 1 then
    raise exception 'A team needs at least one owner. Make someone else owner first.';
  end if;
  update team_members set role = p_role where team_id = p_team and user_id = p_user;
end $$;

create or replace function public.remove_member(p_team uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.team_role(p_team); cur text;
begin
  select role into cur from team_members where team_id = p_team and user_id = p_user;
  if cur is null then return; end if;
  if p_user = auth.uid() then
    if cur = 'owner' and (select count(*) from team_members where team_id = p_team and role = 'owner') = 1 then
      raise exception 'You''re the only owner. Make someone else owner first, or delete the team.';
    end if;
  elsif not (me = 'owner' or (me = 'admin' and cur in ('member','viewer'))) then
    raise exception 'You can''t remove that person';
  end if;
  delete from team_members where team_id = p_team and user_id = p_user;
end $$;

-- ---------- synced notebook items ----------
-- one table for notebooks, sections, entries and image assets; data = the app's own JSON row
create table if not exists public.items (
  id text primary key,
  kind text not null check (kind in ('notebook','section','entry','asset')),
  team_id uuid references public.teams on delete cascade,
  owner_id uuid not null references auth.users on delete cascade default auth.uid(),
  notebook_id text,
  data jsonb not null default '{}',
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
create index if not exists items_team_updated on public.items(team_id, updated_at);
create index if not exists items_owner_updated on public.items(owner_id, updated_at);
create index if not exists items_updated on public.items(updated_at);
create index if not exists items_notebook on public.items(notebook_id);

create or replace function public.items_touch() returns trigger language plpgsql as $$
begin
  new.updated_at := clock_timestamp();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  if tg_op = 'UPDATE' then new.owner_id := old.owner_id; end if;
  return new;
end $$;
drop trigger if exists items_touch on public.items;
create trigger items_touch before insert or update on public.items for each row execute function public.items_touch();

create or replace function public.can_read_item(t uuid, o uuid) returns boolean language sql stable as $$
  select case when t is null then o = auth.uid() else public.is_member(t) end
$$;
create or replace function public.can_write_item(t uuid, o uuid) returns boolean language sql stable as $$
  select case when t is null then o = auth.uid() else public.can_write(t) end
$$;

alter table public.items enable row level security;
drop policy if exists items_read on public.items;
create policy items_read on public.items for select to authenticated using (public.can_read_item(team_id, owner_id));
drop policy if exists items_insert on public.items;
create policy items_insert on public.items for insert to authenticated with check (owner_id = auth.uid() and public.can_write_item(team_id, owner_id));
drop policy if exists items_update on public.items;
create policy items_update on public.items for update to authenticated using (public.can_write_item(team_id, owner_id)) with check (public.can_write_item(team_id, owner_id));
-- no delete policy: deletes are soft (deleted = true) so other devices hear about them

-- Batch upsert with conflict detection. Runs as the caller, so RLS applies.
-- Each row: {id, kind, team_id, notebook_id, data, deleted, base}. base = the updated_at this device last saw.
-- Returns per row: status ok|denied|error, updated_at, and prev (the server's data) when someone else
-- changed it since base, so the app can keep that version as a snapshot.
create or replace function public.push_items(p_rows jsonb) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare r record; cur items; outv jsonb := '[]'; st text; at timestamptz; prev jsonb; prev_by text;
begin
  for r in select * from jsonb_to_recordset(p_rows) as x(id text, kind text, team_id uuid, notebook_id text, data jsonb, deleted boolean, base timestamptz) loop
    prev := null; prev_by := null; at := null; st := 'ok';
    begin
      select * into cur from items where id = r.id for update;
      if not found then
        if coalesce(r.deleted, false) then st := 'gone';
        else
          insert into items(id, kind, team_id, owner_id, notebook_id, data, deleted)
            values (r.id, r.kind, r.team_id, auth.uid(), r.notebook_id, coalesce(r.data, '{}'), false)
            returning updated_at into at;
        end if;
      else
        if cur.updated_by is distinct from auth.uid() and (r.base is null or cur.updated_at > r.base) and not cur.deleted and cur.kind = 'entry' then
          prev := cur.data;
          select name into prev_by from profiles where id = cur.updated_by;
        end if;
        update items set team_id = r.team_id, notebook_id = r.notebook_id,
               data = case when coalesce(r.deleted, false) then cur.data else coalesce(r.data, '{}') end,
               deleted = coalesce(r.deleted, false)
          where id = r.id returning updated_at into at;
        if at is null then st := 'denied'; end if;
      end if;
    exception when insufficient_privilege or unique_violation or check_violation or foreign_key_violation then
      st := 'denied'; at := null; prev := null;
    end;
    outv := outv || jsonb_build_object('id', r.id, 'status', st, 'updated_at', at, 'prev', prev, 'prev_by', prev_by);
  end loop;
  return outv;
end $$;

-- ---------- grants ----------
grant usage on schema public to anon, authenticated;
grant select, update on public.profiles to authenticated;
grant select, update on public.teams to authenticated;
grant select on public.team_members to authenticated;
grant select on public.team_invites to authenticated;
grant select, insert, update on public.items to authenticated;
revoke all on function public.invite_info(text) from public;
grant execute on function public.invite_info(text) to anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['create_team(text,text)','delete_team(uuid)','create_invite(uuid,text,text,int)','regenerate_link(uuid,text,int)','revoke_invite(uuid)',
    'join_with_code(text)','my_invites()','decline_invite(uuid)','set_member_role(uuid,uuid,text)','remove_member(uuid,uuid)','push_items(jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---------- realtime ----------
do $$ begin
  if not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'items') then
    alter publication supabase_realtime add table public.items;
  end if;
  if not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'team_members') then
    alter publication supabase_realtime add table public.team_members;
  end if;
end $$;

-- ---------- storage: images ----------
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('graphite', 'graphite', false, 10485760, array['image/jpeg','image/png','image/webp','image/gif','image/svg+xml','image/avif'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- path = <uploader uid>/<asset id>. Upload into your own folder; read when you can read the asset's item row.
drop policy if exists graphite_upload on storage.objects;
create policy graphite_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'graphite' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists graphite_read on storage.objects;
create policy graphite_read on storage.objects for select to authenticated
  using (bucket_id = 'graphite' and ((storage.foldername(name))[1] = auth.uid()::text
         or exists(select 1 from public.items i where i.kind = 'asset' and i.data->>'path' = storage.objects.name and public.can_read_item(i.team_id, i.owner_id))));
drop policy if exists graphite_delete on storage.objects;
create policy graphite_delete on storage.objects for delete to authenticated
  using (bucket_id = 'graphite' and (storage.foldername(name))[1] = auth.uid()::text);
