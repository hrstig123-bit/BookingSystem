-- Wokr production schema: multi-tenant businesses with isolated operational data.
-- Does not seed MM Coiffure or other demo data.

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type public.member_role as enum ('owner', 'admin', 'staff');

create type public.appointment_status as enum (
  'booked',
  'confirmed',
  'cancelled',
  'completed',
  'no_show'
);

create type public.conversation_status as enum ('ai', 'human', 'closed');

create type public.message_sender_type as enum ('customer', 'ai', 'staff');

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- SECURITY DEFINER so RLS on business_members does not recurse.
create or replace function public.is_business_member(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.business_members
    where business_id = p_business_id
      and profile_id = auth.uid()
  );
$$;

create or replace function public.has_business_role(
  p_business_id uuid,
  p_roles public.member_role[]
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.business_members
    where business_id = p_business_id
      and profile_id = auth.uid()
      and role = any (p_roles)
  );
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null,
  phone text,
  email text,
  address text,
  city text,
  cvr text,
  website text,
  logo_url text,
  timezone text not null default 'Europe/Copenhagen',
  booking_interval_minutes integer not null default 15,
  reminder_hours integer not null default 24,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint businesses_name_not_blank check (char_length(trim(name)) > 0),
  constraint businesses_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint businesses_booking_interval_positive check (booking_interval_minutes > 0),
  constraint businesses_reminder_hours_nonnegative check (reminder_hours >= 0)
);

create unique index businesses_slug_key on public.businesses (slug);

create table public.business_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role public.member_role not null,
  created_at timestamptz not null default now(),
  constraint business_members_unique_profile unique (business_id, profile_id)
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  first_name text not null,
  last_name text not null default '',
  phone text,
  email text,
  notes text,
  preferred_employee_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customers_first_name_not_blank check (char_length(trim(first_name)) > 0)
);

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  profile_id uuid references public.profiles (id) on delete set null,
  name text not null,
  email text,
  phone text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint employees_name_not_blank check (char_length(trim(name)) > 0)
);

alter table public.customers
  add constraint customers_preferred_employee_fk
  foreign key (preferred_employee_id)
  references public.employees (id)
  on delete set null;

create table public.services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null,
  description text,
  price numeric(10, 2) not null,
  duration_minutes integer not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint services_name_not_blank check (char_length(trim(name)) > 0),
  constraint services_price_nonnegative check (price >= 0),
  constraint services_duration_positive check (duration_minutes > 0)
);

create table public.business_hours (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  day_of_week smallint not null,
  is_open boolean not null default true,
  open_time time,
  close_time time,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint business_hours_day_range check (day_of_week between 0 and 6),
  constraint business_hours_unique_day unique (business_id, day_of_week),
  constraint business_hours_open_window check (
    not is_open
    or (open_time is not null and close_time is not null and open_time < close_time)
  )
);

comment on column public.business_hours.day_of_week is
  '0 = Monday … 6 = Sunday (ISO weekday offset used by the Wokr calendar).';

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete restrict,
  employee_id uuid not null references public.employees (id) on delete restrict,
  service_id uuid not null references public.services (id) on delete restrict,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.appointment_status not null default 'booked',
  price numeric(10, 2) not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint appointments_time_order check (ends_at > starts_at),
  constraint appointments_price_nonnegative check (price >= 0)
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  status public.conversation_status not null default 'ai',
  assigned_to_profile_id uuid references public.profiles (id) on delete set null,
  ai_enabled boolean not null default true,
  unread boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conversations_one_per_customer unique (business_id, customer_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_type public.message_sender_type not null,
  sender_profile_id uuid references public.profiles (id) on delete set null,
  body text not null,
  created_at timestamptz not null default now(),
  constraint messages_body_not_blank check (char_length(trim(body)) > 0),
  constraint messages_staff_sender check (
    (sender_type = 'staff' and sender_profile_id is not null)
    or (sender_type in ('customer', 'ai') and sender_profile_id is null)
  )
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

create index business_members_profile_id_idx on public.business_members (profile_id);
create index business_members_business_id_idx on public.business_members (business_id);

create index customers_business_id_idx on public.customers (business_id);
create index customers_business_name_idx
  on public.customers (business_id, last_name, first_name);
create index customers_business_phone_idx
  on public.customers (business_id, phone)
  where phone is not null;

create index employees_business_id_idx on public.employees (business_id);
create unique index employees_business_profile_idx
  on public.employees (business_id, profile_id)
  where profile_id is not null;

create index services_business_id_idx on public.services (business_id);
create index services_business_active_idx
  on public.services (business_id)
  where active;

create index business_hours_business_id_idx on public.business_hours (business_id);

create index appointments_business_starts_idx
  on public.appointments (business_id, starts_at);
create index appointments_customer_id_idx on public.appointments (customer_id);
create index appointments_employee_starts_idx
  on public.appointments (employee_id, starts_at);
create index appointments_service_id_idx on public.appointments (service_id);
create index appointments_business_status_starts_idx
  on public.appointments (business_id, status, starts_at);

create index conversations_business_id_idx on public.conversations (business_id);
create index conversations_customer_id_idx on public.conversations (customer_id);
create index conversations_assigned_idx
  on public.conversations (assigned_to_profile_id)
  where assigned_to_profile_id is not null;

create index messages_conversation_created_idx
  on public.messages (conversation_id, created_at);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute procedure public.set_updated_at();

create trigger businesses_set_updated_at
  before update on public.businesses
  for each row execute procedure public.set_updated_at();

create trigger customers_set_updated_at
  before update on public.customers
  for each row execute procedure public.set_updated_at();

create trigger employees_set_updated_at
  before update on public.employees
  for each row execute procedure public.set_updated_at();

create trigger services_set_updated_at
  before update on public.services
  for each row execute procedure public.set_updated_at();

create trigger business_hours_set_updated_at
  before update on public.business_hours
  for each row execute procedure public.set_updated_at();

create trigger appointments_set_updated_at
  before update on public.appointments
  for each row execute procedure public.set_updated_at();

create trigger conversations_set_updated_at
  before update on public.conversations
  for each row execute procedure public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Tenant isolation: child rows must belong to the same business
-- ---------------------------------------------------------------------------

create or replace function public.enforce_customer_tenant()
returns trigger
language plpgsql
as $$
begin
  if new.preferred_employee_id is not null
     and not exists (
       select 1
       from public.employees e
       where e.id = new.preferred_employee_id
         and e.business_id = new.business_id
     )
  then
    raise exception 'preferred_employee_id must belong to the same business';
  end if;
  return new;
end;
$$;

create trigger customers_enforce_tenant
  before insert or update on public.customers
  for each row execute procedure public.enforce_customer_tenant();

create or replace function public.enforce_employee_tenant()
returns trigger
language plpgsql
as $$
begin
  if new.profile_id is not null
     and not exists (
       select 1
       from public.business_members m
       where m.business_id = new.business_id
         and m.profile_id = new.profile_id
     )
  then
    raise exception 'employee profile_id must be a member of the same business';
  end if;
  return new;
end;
$$;

create trigger employees_enforce_tenant
  before insert or update on public.employees
  for each row execute procedure public.enforce_employee_tenant();

create or replace function public.enforce_appointment_tenant()
returns trigger
language plpgsql
as $$
begin
  if not exists (
    select 1 from public.customers c
    where c.id = new.customer_id and c.business_id = new.business_id
  ) then
    raise exception 'appointment customer_id must belong to the same business';
  end if;

  if not exists (
    select 1 from public.employees e
    where e.id = new.employee_id and e.business_id = new.business_id
  ) then
    raise exception 'appointment employee_id must belong to the same business';
  end if;

  if not exists (
    select 1 from public.services s
    where s.id = new.service_id and s.business_id = new.business_id
  ) then
    raise exception 'appointment service_id must belong to the same business';
  end if;

  return new;
end;
$$;

create trigger appointments_enforce_tenant
  before insert or update on public.appointments
  for each row execute procedure public.enforce_appointment_tenant();

create or replace function public.enforce_conversation_tenant()
returns trigger
language plpgsql
as $$
begin
  if not exists (
    select 1 from public.customers c
    where c.id = new.customer_id and c.business_id = new.business_id
  ) then
    raise exception 'conversation customer_id must belong to the same business';
  end if;

  if new.assigned_to_profile_id is not null
     and not exists (
       select 1
       from public.business_members m
       where m.business_id = new.business_id
         and m.profile_id = new.assigned_to_profile_id
     )
  then
    raise exception 'assigned_to_profile_id must be a member of the same business';
  end if;

  return new;
end;
$$;

create trigger conversations_enforce_tenant
  before insert or update on public.conversations
  for each row execute procedure public.enforce_conversation_tenant();

-- ---------------------------------------------------------------------------
-- Auth: create a profile row for every new Supabase user
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'name', ''),
    coalesce(new.email, '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- First member of a new business becomes owner.
create or replace function public.handle_new_business()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    insert into public.business_members (business_id, profile_id, role)
    values (new.id, auth.uid(), 'owner');
  end if;
  return new;
end;
$$;

create trigger on_business_created
  after insert on public.businesses
  for each row execute procedure public.handle_new_business();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.customers enable row level security;
alter table public.employees enable row level security;
alter table public.services enable row level security;
alter table public.business_hours enable row level security;
alter table public.appointments enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

alter table public.profiles force row level security;
alter table public.businesses force row level security;
alter table public.business_members force row level security;
alter table public.customers force row level security;
alter table public.employees force row level security;
alter table public.services force row level security;
alter table public.business_hours force row level security;
alter table public.appointments force row level security;
alter table public.conversations force row level security;
alter table public.messages force row level security;

-- profiles
create policy profiles_select_self_or_teammates
  on public.profiles
  for select
  to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1
      from public.business_members mine
      join public.business_members theirs
        on theirs.business_id = mine.business_id
      where mine.profile_id = auth.uid()
        and theirs.profile_id = profiles.id
    )
  );

create policy profiles_update_self
  on public.profiles
  for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- businesses
create policy businesses_select_member
  on public.businesses
  for select
  to authenticated
  using (public.is_business_member(id));

create policy businesses_insert_authenticated
  on public.businesses
  for insert
  to authenticated
  with check (auth.uid() is not null);

create policy businesses_update_owner_admin
  on public.businesses
  for update
  to authenticated
  using (public.has_business_role(id, array['owner', 'admin']::public.member_role[]))
  with check (public.has_business_role(id, array['owner', 'admin']::public.member_role[]));

create policy businesses_delete_owner
  on public.businesses
  for delete
  to authenticated
  using (public.has_business_role(id, array['owner']::public.member_role[]));

-- business_members
create policy business_members_select_member
  on public.business_members
  for select
  to authenticated
  using (public.is_business_member(business_id));

create policy business_members_insert_owner_admin
  on public.business_members
  for insert
  to authenticated
  with check (
    public.has_business_role(business_id, array['owner', 'admin']::public.member_role[])
  );

create policy business_members_update_owner_admin
  on public.business_members
  for update
  to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin']::public.member_role[]))
  with check (public.has_business_role(business_id, array['owner', 'admin']::public.member_role[]));

create policy business_members_delete_owner_admin
  on public.business_members
  for delete
  to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin']::public.member_role[]));

-- Generic tenant policies for operational tables
create policy customers_member_all
  on public.customers
  for all
  to authenticated
  using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

create policy employees_member_all
  on public.employees
  for all
  to authenticated
  using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

create policy services_member_all
  on public.services
  for all
  to authenticated
  using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

create policy business_hours_member_all
  on public.business_hours
  for all
  to authenticated
  using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

create policy appointments_member_all
  on public.appointments
  for all
  to authenticated
  using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

create policy conversations_member_all
  on public.conversations
  for all
  to authenticated
  using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

create policy messages_member_all
  on public.messages
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.conversations c
      where c.id = messages.conversation_id
        and public.is_business_member(c.business_id)
    )
  )
  with check (
    exists (
      select 1
      from public.conversations c
      where c.id = messages.conversation_id
        and public.is_business_member(c.business_id)
    )
  );

-- No policies for anon: public booking is deferred and must not be opened yet.

revoke all on public.profiles from anon;
revoke all on public.businesses from anon;
revoke all on public.business_members from anon;
revoke all on public.customers from anon;
revoke all on public.employees from anon;
revoke all on public.services from anon;
revoke all on public.business_hours from anon;
revoke all on public.appointments from anon;
revoke all on public.conversations from anon;
revoke all on public.messages from anon;

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.businesses to authenticated;
grant select, insert, update, delete on public.business_members to authenticated;
grant select, insert, update, delete on public.customers to authenticated;
grant select, insert, update, delete on public.employees to authenticated;
grant select, insert, update, delete on public.services to authenticated;
grant select, insert, update, delete on public.business_hours to authenticated;
grant select, insert, update, delete on public.appointments to authenticated;
grant select, insert, update, delete on public.conversations to authenticated;
grant select, insert, update, delete on public.messages to authenticated;

grant execute on function public.is_business_member(uuid) to authenticated;
grant execute on function public.has_business_role(uuid, public.member_role[]) to authenticated;
