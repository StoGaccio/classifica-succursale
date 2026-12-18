-- Da incollare in Supabase > SQL Editor ed eseguire una volta sola.

create table public.classi (
  id        text primary key,
  nome      text not null,
  indirizzo text not null check (indirizzo in ('SA', 'S', 'SU')),
  piano     smallint not null,
  aula      smallint not null
);

create table public.admin (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  aggiunto_il timestamptz not null default now()
);

create table public.punti (
  id        bigint generated always as identity primary key,
  classe    text not null references public.classi (id) on delete cascade,
  punti     integer not null check (punti <> 0),
  motivo    text not null check (length(trim(motivo)) > 0),
  creato_il timestamptz not null default now(),
  creato_da uuid default auth.uid() references auth.users (id) on delete set null
);

create index punti_creato_il on public.punti (creato_il desc);


-- Permessi

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.admin where user_id = auth.uid());
$$;

create or replace function public.aggiungi_admin(p_email text)
returns void
language plpgsql security definer
set search_path = public, auth
as $$
declare
  uid uuid;
begin
  if not public.is_admin() then
    raise exception 'Non autorizzato';
  end if;

  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is null then
    raise exception 'Nessun account con questa email';
  end if;

  insert into public.admin (user_id, email)
  values (uid, lower(trim(p_email)))
  on conflict (user_id) do nothing;
end;
$$;

revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.aggiungi_admin(text) from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.aggiungi_admin(text) to authenticated;

alter table public.classi enable row level security;
alter table public.punti  enable row level security;
alter table public.admin  enable row level security;

create policy "classi: lettura pubblica" on public.classi for select using (true);

create policy "punti: lettura pubblica"  on public.punti for select using (true);
create policy "punti: inserimento admin" on public.punti for insert with check (public.is_admin());
create policy "punti: modifica admin"    on public.punti for update using (public.is_admin()) with check (public.is_admin());
create policy "punti: cancellazione admin" on public.punti for delete using (public.is_admin());

create policy "admin: lettura admin" on public.admin for select using (public.is_admin());
create policy "admin: rimozione admin" on public.admin for delete using (public.is_admin() and user_id <> auth.uid());

grant select on public.classi, public.punti to anon, authenticated;
grant insert, update, delete on public.punti to authenticated;
grant select, delete on public.admin to authenticated;


-- Aggiornamento in diretta della classifica
alter publication supabase_realtime add table public.punti;


-- Classi della succursale, a.s. 2026/27
insert into public.classi (id, nome, indirizzo, piano, aula) values
  ('1E-SA', '1E', 'SA', 1, 2),
  ('2A-S',  '2A', 'S',  1, 3),
  ('1A-S',  '1A', 'S',  1, 4),
  ('2C-SA', '2C', 'SA', 1, 5),
  ('1C-SA', '1C', 'SA', 1, 6),
  ('2D-SA', '2D', 'SA', 1, 7),
  ('1D-SA', '1D', 'SA', 1, 8),
  ('1B-SU', '1B', 'SU', 2, 3),
  ('2B-S',  '2B', 'S',  2, 4),
  ('1B-S',  '1B', 'S',  2, 5),
  ('1A-SU', '1A', 'SU', 2, 6),
  ('2A-SU', '2A', 'SU', 2, 7),
  ('1C-SU', '1C', 'SU', 2, 8);


-- Primo admin: crea prima l'utente da Authentication > Users > Add user,
-- poi togli il commento qui sotto, metti la sua email ed esegui.
-- insert into public.admin (user_id, email)
-- select id, email from auth.users where email = 'nome@esempio.it';
