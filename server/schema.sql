-- Wokr database. Køres automatisk, når serveren starter (alt er "if not exists").
-- Datoer gemmes som 'YYYY-MM-DD' og klokkeslæt som 'HH:MM' i salonens lokale tid.

create table if not exists users (
  id text primary key,
  email text not null unique,
  name text not null default '',
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  token text primary key,
  user_id text not null references users (id) on delete cascade,
  expires_at timestamptz not null
);

create table if not exists businesses (
  id text primary key,
  slug text not null unique,
  name text not null,
  city text not null default '',
  address text not null default '',
  phone text not null default '',
  email text not null default '',
  cvr text not null default '',
  website text not null default '',
  booking_interval_minutes integer not null default 15,
  reminder_hours integer not null default 24,
  created_at timestamptz not null default now()
);

create table if not exists business_members (
  business_id text not null references businesses (id) on delete cascade,
  user_id text not null references users (id) on delete cascade,
  role text not null default 'owner',
  primary key (business_id, user_id)
);

create table if not exists opening_hours (
  business_id text not null references businesses (id) on delete cascade,
  day_index smallint not null check (day_index between 0 and 6), -- 0 = mandag
  closed boolean not null default false,
  open text not null default '09:00',
  close text not null default '17:00',
  primary key (business_id, day_index)
);

create table if not exists staff (
  id text primary key,
  business_id text not null references businesses (id) on delete cascade,
  name text not null,
  role text not null default '',
  sort_order integer not null default 0
);

create table if not exists services (
  id text primary key,
  business_id text not null references businesses (id) on delete cascade,
  name text not null,
  duration_minutes integer not null check (duration_minutes > 0),
  price_dkk integer not null check (price_dkk >= 0),
  created_at timestamptz not null default now()
);

create table if not exists customers (
  id text primary key,
  business_id text not null references businesses (id) on delete cascade,
  name text not null,
  phone text not null default '',
  email text not null default '',
  notes text not null default '',
  preferred_staff text not null default '',
  customer_since text not null default '',
  last_visit text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists appointments (
  id text primary key,
  business_id text not null references businesses (id) on delete cascade,
  customer_id text not null references customers (id) on delete cascade,
  service_id text not null,
  staff_name text not null,
  date text not null,
  time text not null,
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'completed', 'cancelled', 'declined')),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists appointments_business_date on appointments (business_id, date);

create table if not exists time_off (
  id text primary key,
  business_id text not null references businesses (id) on delete cascade,
  date text not null,
  start_time text not null,
  end_time text not null,
  staff_name text,
  note text not null default ''
);

create table if not exists conversations (
  id text primary key,
  business_id text not null references businesses (id) on delete cascade,
  customer_id text not null references customers (id) on delete cascade,
  unread boolean not null default true,
  handled_by text not null default 'ai' check (handled_by in ('ai', 'owner'))
);

create table if not exists messages (
  id text primary key,
  conversation_id text not null references conversations (id) on delete cascade,
  sender text not null check (sender in ('customer', 'business')),
  author text not null check (author in ('customer', 'ai', 'owner')),
  body text not null,
  sent_at text not null,
  created_at timestamptz not null default now()
);

-- Kundenøgler: én pr. kunde, bruges én gang til at oprette sig (se server/keys.ts).
create table if not exists invite_keys (
  key text primary key,
  note text not null default '',
  created_at timestamptz not null default now(),
  used_at timestamptz,
  business_id text references businesses (id) on delete set null
);

alter table businesses add column if not exists customer_key text;

-- Opsætningsguiden: hvornår virksomheden har gennemført (eller sprunget) guiden over.
alter table businesses add column if not exists onboarded_at timestamptz;

-- Hvornår kunden satte flueben ved privatlivspolitikken på bookingsiden.
alter table appointments add column if not exists privacy_accepted_at timestamptz;

-- Hvornår ejeren accepterede Wokrs vilkår ved tilmelding, og hvilken version.
alter table businesses add column if not exists terms_accepted_at timestamptz;
alter table businesses add column if not exists terms_version text;

-- Kunden accepterer privatlivspolitikken første gang, de booker online; derefter huskes det.
alter table customers add column if not exists privacy_accepted_at timestamptz;
update customers c
   set privacy_accepted_at = a.first_accepted
  from (select customer_id, min(privacy_accepted_at) as first_accepted
          from appointments
         where privacy_accepted_at is not null
         group by customer_id) a
 where c.id = a.customer_id and c.privacy_accepted_at is null;
