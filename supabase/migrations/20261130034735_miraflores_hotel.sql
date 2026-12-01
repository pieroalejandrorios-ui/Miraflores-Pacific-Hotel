-- Datos del hotel accesibles exclusivamente desde el servidor Node.js.
create schema hotel_private;
revoke all on schema hotel_private from public, anon, authenticated;

create role miraflores_app nologin nosuperuser nocreatedb nocreaterole noinherit nobypassrls connection limit 8;
grant usage on schema hotel_private to miraflores_app;

create table hotel_private.users (
  id integer generated always as identity primary key,
  username text not null check(length(username) between 3 and 32),
  email text not null check(length(email) <= 254),
  dni_digest text not null unique,
  dni_last4 text not null check(dni_last4 ~ '^[0-9]{4}$'),
  password_hash text not null,
  role text not null check(role in ('admin','usuario')),
  created_at text not null
);
create unique index users_username_unique on hotel_private.users(lower(username));
create unique index users_email_unique on hotel_private.users(lower(email));

create table hotel_private.sessions (
  id text primary key,
  user_id integer references hotel_private.users(id) on delete cascade,
  csrf text not null,
  expires_at bigint not null
);
create index sessions_user_idx on hotel_private.sessions(user_id);
create index sessions_expiry_idx on hotel_private.sessions(expires_at);

create table hotel_private.reservations (
  id text primary key,
  user_id integer not null references hotel_private.users(id),
  check_in text not null,
  check_out text not null check(check_out > check_in),
  items text not null check(jsonb_typeof(items::jsonb)='array'),
  quantity integer not null check(quantity between 1 and 2),
  status text not null check(status in ('pendiente','confirmada','cancelada','finalizada')),
  created_at text not null
);
create index reservations_user_idx on hotel_private.reservations(user_id,status,check_out);
create index reservations_created_idx on hotel_private.reservations(created_at desc);

create table hotel_private.complaints (
  id text primary key,
  user_id integer not null references hotel_private.users(id),
  type text not null check(type in ('Reclamo','Queja')),
  payload text not null,
  status text not null check(status in ('recibido','en_revision','atendido')),
  response text not null default '',
  created_at text not null
);
create index complaints_user_idx on hotel_private.complaints(user_id,created_at desc);
create index complaints_pending_idx on hotel_private.complaints(status) where status <> 'atendido';

create table hotel_private.audit (
  id integer generated always as identity primary key,
  actor_id integer not null references hotel_private.users(id),
  action text not null,
  resource_id text not null,
  created_at text not null
);
create index audit_actor_idx on hotel_private.audit(actor_id);

create table hotel_private.rate_limits (
  bucket text primary key,
  attempts integer not null,
  expires_at bigint not null
);
create index rate_limits_expiry_idx on hotel_private.rate_limits(expires_at);

revoke all on all tables in schema hotel_private from public,anon,authenticated;
revoke all on all sequences in schema hotel_private from public,anon,authenticated;
grant select,insert on hotel_private.users,hotel_private.audit to miraflores_app;
grant select,insert,delete on hotel_private.sessions to miraflores_app;
grant select,insert,update on hotel_private.reservations,hotel_private.complaints to miraflores_app;
grant select,insert,update,delete on hotel_private.rate_limits to miraflores_app;
grant usage,select on all sequences in schema hotel_private to miraflores_app;

alter table hotel_private.users enable row level security;
alter table hotel_private.sessions enable row level security;
alter table hotel_private.reservations enable row level security;
alter table hotel_private.complaints enable row level security;
alter table hotel_private.audit enable row level security;
alter table hotel_private.rate_limits enable row level security;
create policy backend_access on hotel_private.users to miraflores_app using(true) with check(true);
create policy backend_access on hotel_private.sessions to miraflores_app using(true) with check(true);
create policy backend_access on hotel_private.reservations to miraflores_app using(true) with check(true);
create policy backend_access on hotel_private.complaints to miraflores_app using(true) with check(true);
create policy backend_access on hotel_private.audit to miraflores_app using(true) with check(true);
create policy backend_access on hotel_private.rate_limits to miraflores_app using(true) with check(true);

-- Refuerza el máximo de dos habitaciones incluso ante escrituras concurrentes.
create function hotel_private.enforce_room_limit() returns trigger
language plpgsql security invoker set search_path='' as $$
declare active_rooms integer;
begin
  if tg_op='UPDATE' and new.user_id <> old.user_id then
    raise exception 'No se puede cambiar el propietario de una reserva' using errcode='23514';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(63117,new.user_id);
  if new.status in ('pendiente','confirmada') and new.check_out > to_char(timezone('America/Lima',now()),'YYYY-MM-DD') then
    select coalesce(sum(quantity),0) into active_rooms from hotel_private.reservations
      where user_id=new.user_id and id<>new.id
      and status in ('pendiente','confirmada')
      and check_out>to_char(timezone('America/Lima',now()),'YYYY-MM-DD');
    if active_rooms+new.quantity>2 then
      raise exception 'Máximo de dos habitaciones activas por usuario' using errcode='23514';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function hotel_private.enforce_room_limit() from public,anon,authenticated;
grant execute on function hotel_private.enforce_room_limit() to miraflores_app;
create trigger reservations_room_limit before insert or update on hotel_private.reservations
for each row execute function hotel_private.enforce_room_limit();

comment on schema hotel_private is 'Miraflores Pacific Hotel. Esquema privado; no exponer en la Data API. El servidor aplica permisos usuario/admin.';
