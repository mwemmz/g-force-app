// Database schema. Each migration is a list of single statements (works on Postgres and the embedded dev database).
// `npm run db:schema` writes the same SQL to db/schema.sql for DBAs.

export const MIGRATIONS: { id: string; statements: string[] }[] = [
  {
    id: '001_init',
    statements: [
      `create table users (
        id uuid primary key default gen_random_uuid(),
        email text not null,
        full_name text not null check (char_length(full_name) between 2 and 120),
        phone text check (phone is null or phone ~ '^\\+?[0-9]{9,15}$'),
        role text not null check (role in ('client','operator','supervisor','admin')),
        client_type text check (client_type in ('individual','corporate')),
        company_name text check (company_name is null or char_length(company_name) <= 120),
        password_hash text not null,
        must_change_password boolean not null default false,
        status text not null default 'active' check (status in ('active','disabled')),
        on_call boolean not null default false,
        mfa_secret_enc text,
        mfa_pending_enc text,
        mfa_enabled_at timestamptz,
        mfa_last_step bigint,
        consent_at timestamptz,
        consent_version text,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now(),
        check ((role = 'client' and client_type is not null) or (role <> 'client'))
      )`,
      `create unique index users_email_lower on users (lower(email))`,
      `create table recovery_codes (
        id uuid primary key default gen_random_uuid(),
        user_id uuid not null references users(id) on delete cascade,
        code_hash text not null,
        used_at timestamptz
      )`,
      `create index recovery_codes_user on recovery_codes (user_id)`,
      `create table sessions (
        id uuid primary key default gen_random_uuid(),
        user_id uuid not null references users(id) on delete cascade,
        token_hash text not null unique,
        mfa_verified boolean not null default false,
        created_at timestamptz not null default now(),
        last_seen_at timestamptz not null default now(),
        expires_at timestamptz not null,
        ip text,
        user_agent text
      )`,
      `create index sessions_user on sessions (user_id)`,
      `create table auth_attempts (
        id integer generated always as identity primary key,
        kind text not null,
        key text not null,
        ok boolean not null,
        at timestamptz not null default now()
      )`,
      `create index auth_attempts_lookup on auth_attempts (kind, key, at)`,
      `create table guards (
        id uuid primary key default gen_random_uuid(),
        full_name text not null check (char_length(full_name) between 2 and 120),
        phone text not null check (phone ~ '^\\+?[0-9]{9,15}$'),
        role text not null default 'patrol' check (role in ('patrol','access','cctv','k9','supervisor')),
        site text check (site is null or char_length(site) <= 120),
        status text not null default 'active' check (status in ('active','inactive')),
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      )`,
      `create table bookings (
        id uuid primary key default gen_random_uuid(),
        client_id uuid not null references users(id),
        status text not null default 'requested'
          check (status in ('requested','confirmed','assigned','in_progress','done','cancelled')),
        services text[] not null check (cardinality(services) between 1 and 5),
        site_name text not null check (char_length(site_name) between 2 and 120),
        site_address text not null check (char_length(site_address) between 5 and 240),
        start_date date not null,
        end_date date not null,
        guards_requested integer not null check (guards_requested between 1 and 50),
        notes text check (notes is null or char_length(notes) <= 1000),
        assigned_guard_id uuid references guards(id),
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now(),
        check (end_date >= start_date)
      )`,
      `create index bookings_client on bookings (client_id, created_at desc)`,
      `create index bookings_status on bookings (status, created_at desc)`,
      `create table alerts (
        id uuid primary key default gen_random_uuid(),
        client_id uuid not null references users(id),
        type text not null check (type in ('panic','intruder','fire','medical','other')),
        status text not null default 'triggered'
          check (status in ('triggered','acknowledged','dispatched','resolved','false_alarm')),
        address_text text check (address_text is null or char_length(address_text) <= 240),
        lat double precision check (lat is null or lat between -90 and 90),
        lng double precision check (lng is null or lng between -180 and 180),
        triggered_at timestamptz not null default now(),
        acknowledged_at timestamptz,
        acknowledged_by uuid references users(id),
        dispatched_at timestamptz,
        assigned_guard_id uuid references guards(id),
        resolved_at timestamptz,
        resolved_by uuid references users(id),
        resolution_note text check (resolution_note is null or char_length(resolution_note) <= 500),
        escalated_at timestamptz
      )`,
      `create index alerts_open on alerts (status, triggered_at desc)`,
      `create index alerts_client on alerts (client_id, triggered_at desc)`,
      `create table sms_outbox (
        id uuid primary key default gen_random_uuid(),
        to_phone text not null,
        body text not null check (char_length(body) <= 320),
        kind text not null,
        related_id uuid,
        status text not null default 'queued' check (status in ('queued','sent','failed')),
        provider text,
        attempts integer not null default 0,
        created_at timestamptz not null default now()
      )`,
      `create table audit_log (
        id integer generated always as identity primary key,
        at timestamptz not null default now(),
        actor_id uuid,
        actor_role text,
        action text not null,
        entity text,
        entity_id text,
        ip text,
        meta jsonb not null default '{}'::jsonb
      )`,
      `create index audit_log_at on audit_log (at desc)`,
      // The audit log is append-only: any UPDATE, DELETE or TRUNCATE is rejected by the database itself.
      `create function audit_no_mutate() returns trigger language plpgsql as $$
        begin raise exception 'audit_log is append-only'; end $$`,
      `create trigger audit_no_row_mutate before update or delete on audit_log
        for each row execute function audit_no_mutate()`,
      `create trigger audit_no_truncate before truncate on audit_log
        for each statement execute function audit_no_mutate()`,
      // On Supabase the data API roles must never see these tables: the app talks to Postgres directly.
      `do $$
        declare t text;
        begin
          for t in select tablename from pg_tables where schemaname = 'public' loop
            execute format('alter table public.%I enable row level security', t);
          end loop;
          if exists (select 1 from pg_roles where rolname = 'anon') then
            execute 'revoke all on all tables in schema public from anon';
            execute 'revoke all on all functions in schema public from anon';
          end if;
          if exists (select 1 from pg_roles where rolname = 'authenticated') then
            execute 'revoke all on all tables in schema public from authenticated';
            execute 'revoke all on all functions in schema public from authenticated';
          end if;
        end $$`,
    ],
  },
  {
    id: '002_booking_site_location',
    statements: [
      // Optional pin for the site, so the client map can show it. Both or neither; old bookings keep working.
      `alter table bookings add column site_lat double precision check (site_lat is null or site_lat between -90 and 90)`,
      `alter table bookings add column site_lng double precision check (site_lng is null or site_lng between -180 and 180)`,
      `alter table bookings add constraint bookings_site_pin_both check ((site_lat is null) = (site_lng is null))`,
    ],
  },
  {
    id: '003_support_chat',
    statements: [
      // One ongoing conversation per client. 'needs_staff' means a person owes the client a reply (due_at is 24 hours after the hand-off).
      `create table support_threads (
        id uuid primary key default gen_random_uuid(),
        client_id uuid not null unique references users(id) on delete cascade,
        status text not null default 'open' check (status in ('open','needs_staff','answered','closed')),
        due_at timestamptz,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      )`,
      `create index support_threads_queue on support_threads (status, due_at)`,
      `create table support_messages (
        id uuid primary key default gen_random_uuid(),
        seq bigint generated always as identity,
        thread_id uuid not null references support_threads(id) on delete cascade,
        sender text not null check (sender in ('client','assistant','staff')),
        staff_id uuid references users(id) on delete set null,
        body text not null check (char_length(body) between 1 and 2000),
        created_at timestamptz not null default now()
      )`,
      `create index support_messages_thread on support_messages (thread_id, seq)`,
      `alter table support_threads enable row level security`,
      `alter table support_messages enable row level security`,
    ],
  },
  {
    id: '004_voice_calls',
    statements: [
      // In-app voice calls between a client and the control room. Only call set-up messages are stored, never audio.
      `create table calls (
        id uuid primary key default gen_random_uuid(),
        client_id uuid not null references users(id) on delete cascade,
        staff_id uuid references users(id) on delete set null,
        alert_id uuid references alerts(id) on delete set null,
        initiated_by text not null check (initiated_by in ('client','staff')),
        status text not null default 'ringing' check (status in ('ringing','active','ended','declined','missed')),
        end_reason text,
        created_at timestamptz not null default now(),
        answered_at timestamptz,
        ended_at timestamptz,
        client_seen_at timestamptz,
        staff_seen_at timestamptz
      )`,
      // A client can only be in one live call at a time, even if two requests arrive together.
      `create unique index calls_one_live_per_client on calls (client_id) where status in ('ringing','active')`,
      `create index calls_queue on calls (status, created_at)`,
      `create table call_signals (
        seq bigint generated always as identity primary key,
        call_id uuid not null references calls(id) on delete cascade,
        from_side text not null check (from_side in ('client','staff')),
        kind text not null check (kind in ('offer','answer','ice')),
        payload text not null check (char_length(payload) <= 8000),
        created_at timestamptz not null default now()
      )`,
      `create index call_signals_call on call_signals (call_id, seq)`,
      `alter table calls enable row level security`,
      `alter table call_signals enable row level security`,
    ],
  },
  {
    id: '005_recordings_and_guard_login',
    statements: [
      // Guards sign in as users with the 'guard' role, linked to their guard record.
      `alter table users drop constraint users_role_check`,
      `alter table users add constraint users_role_check check (role in ('client','operator','supervisor','admin','guard'))`,
      `alter table users add column guard_id uuid references guards(id) on delete set null`,
      `create unique index users_one_login_per_guard on users (guard_id) where guard_id is not null`,
      // A call is only recorded when this is set when it starts, and both sides are shown a notice.
      `alter table calls add column recorded boolean not null default false`,
      // Voice messages, recorded calls and guard shift notes. Audio is stored in the database; transcripts are made on a device, not on the server.
      `create table recordings (
        id uuid primary key default gen_random_uuid(),
        kind text not null check (kind in ('voicemail','call','shift_note')),
        owner_id uuid not null references users(id) on delete cascade,
        guard_id uuid references guards(id) on delete set null,
        call_id uuid references calls(id) on delete set null,
        shift text check (shift in ('start','end')),
        site text check (site is null or char_length(site) <= 120),
        duration_s integer not null check (duration_s between 1 and 7200),
        mime text not null check (mime in ('audio/webm','audio/ogg','audio/mp4')),
        size_bytes integer not null check (size_bytes between 100 and 8388608),
        audio bytea not null,
        transcript text check (transcript is null or char_length(transcript) <= 20000),
        report text check (report is null or char_length(report) <= 30000),
        transcript_status text not null default 'pending' check (transcript_status in ('pending','done')),
        created_at timestamptz not null default now()
      )`,
      `create index recordings_recent on recordings (created_at desc)`,
      `create index recordings_owner on recordings (owner_id, created_at desc)`,
      `create unique index recordings_one_per_call on recordings (call_id) where kind = 'call'`,
      `alter table recordings enable row level security`,
    ],
  },
  {
    id: '006_guard_backup_alerts',
    statements: [
      `alter table alerts drop constraint alerts_type_check`,
      `alter table alerts add constraint alerts_type_check check (type in ('panic','intruder','fire','medical','other','backup'))`,
    ],
  },
  {
    id: '007_clients_checkins_ratings_groups',
    statements: [
      // Private notes staff keep about a client. Clients never see them.
      `create table client_notes (
        id uuid primary key default gen_random_uuid(),
        client_id uuid not null references users(id) on delete cascade,
        author_id uuid references users(id) on delete set null,
        body text not null check (char_length(body) between 1 and 1000),
        created_at timestamptz not null default now()
      )`,
      `create index client_notes_client on client_notes (client_id, created_at desc)`,
      // A guard says "I am at my post" or "I am leaving my post". Location is optional and only taken at that moment.
      `create table guard_checkins (
        id uuid primary key default gen_random_uuid(),
        guard_id uuid not null references guards(id) on delete cascade,
        user_id uuid references users(id) on delete set null,
        kind text not null check (kind in ('in','out')),
        site text check (site is null or char_length(site) <= 120),
        lat double precision check (lat is null or lat between -90 and 90),
        lng double precision check (lng is null or lng between -180 and 180),
        note text check (note is null or char_length(note) <= 300),
        at timestamptz not null default now()
      )`,
      `create index guard_checkins_guard on guard_checkins (guard_id, at desc)`,
      `create index guard_checkins_recent on guard_checkins (at desc)`,
      // One rating per finished booking, written by the client who made it.
      `create table ratings (
        id uuid primary key default gen_random_uuid(),
        booking_id uuid not null unique references bookings(id) on delete cascade,
        client_id uuid not null references users(id) on delete cascade,
        guard_id uuid references guards(id) on delete set null,
        stars integer not null check (stars between 1 and 5),
        comment text check (comment is null or char_length(comment) <= 1000),
        created_at timestamptz not null default now()
      )`,
      `create index ratings_recent on ratings (created_at desc)`,
      `create index ratings_guard on ratings (guard_id)`,
      // Group conversations run by the control room. The three built-in kinds follow the client list automatically; "special" groups have named members.
      `create table chat_groups (
        id uuid primary key default gen_random_uuid(),
        name text not null check (char_length(name) between 2 and 80),
        description text check (description is null or char_length(description) <= 300),
        kind text not null check (kind in ('all_clients','all_individual','all_corporate','special')),
        posting text not null default 'staff_only' check (posting in ('staff_only','everyone')),
        archived boolean not null default false,
        created_by uuid references users(id) on delete set null,
        created_at timestamptz not null default now()
      )`,
      `create table chat_group_members (
        group_id uuid not null references chat_groups(id) on delete cascade,
        user_id uuid not null references users(id) on delete cascade,
        added_at timestamptz not null default now(),
        primary key (group_id, user_id)
      )`,
      `create index chat_group_members_user on chat_group_members (user_id)`,
      `create table chat_messages (
        id uuid primary key default gen_random_uuid(),
        seq bigint generated always as identity,
        group_id uuid not null references chat_groups(id) on delete cascade,
        sender_id uuid references users(id) on delete set null,
        body text not null check (char_length(body) between 1 and 2000),
        pinned boolean not null default false,
        deleted_at timestamptz,
        created_at timestamptz not null default now()
      )`,
      `create index chat_messages_group on chat_messages (group_id, seq)`,
      `create table chat_reads (
        group_id uuid not null references chat_groups(id) on delete cascade,
        user_id uuid not null references users(id) on delete cascade,
        last_seq bigint not null default 0,
        primary key (group_id, user_id)
      )`,
      // Where each staff member last looked at their notifications.
      `create table notif_seen (
        user_id uuid primary key references users(id) on delete cascade,
        seen_at timestamptz not null default now()
      )`,
      `alter table client_notes enable row level security`,
      `alter table guard_checkins enable row level security`,
      `alter table ratings enable row level security`,
      `alter table chat_groups enable row level security`,
      `alter table chat_group_members enable row level security`,
      `alter table chat_messages enable row level security`,
      `alter table chat_reads enable row level security`,
      `alter table notif_seen enable row level security`,
    ],
  },
  {
    id: '008_push_notifications',
    statements: [
      // One row per phone or browser that asked for alerts. It goes away when that sign-in is removed (sign out, password reset, account disabled).
      `create table push_subscriptions (
        id uuid primary key default gen_random_uuid(),
        user_id uuid not null references users(id) on delete cascade,
        session_id uuid not null references sessions(id) on delete cascade,
        endpoint text not null unique check (char_length(endpoint) <= 1000),
        p256dh text not null check (char_length(p256dh) <= 200),
        auth text not null check (char_length(auth) <= 100),
        created_at timestamptz not null default now()
      )`,
      `create index push_subscriptions_user on push_subscriptions (user_id)`,
      // The server's own signing key pair for web push, made once. The private half is encrypted.
      `create table app_keys (name text primary key, value text not null)`,
      `alter table push_subscriptions enable row level security`,
      `alter table app_keys enable row level security`,
    ],
  },
  {
    id: '009_guard_onboarding',
    statements: [
      // Identity details are kept apart from the roster, so ordinary guard lists never carry them.
      // The ID number and both files are encrypted; national_id_hash only serves to spot the same person twice.
      `create table guard_profiles (
        guard_id uuid primary key references guards(id) on delete cascade,
        national_id_enc text,
        national_id_hash text unique,
        email text check (email is null or char_length(email) <= 254),
        gender text check (gender is null or gender in ('male','female')),
        date_of_birth date,
        home_address text check (home_address is null or char_length(home_address) <= 240),
        emergency_name text not null check (char_length(emergency_name) between 2 and 120),
        emergency_phone text not null check (char_length(emergency_phone) <= 20),
        start_date date,
        onboarded_by uuid references users(id) on delete set null,
        created_at timestamptz not null default now()
      )`,
      `create table guard_documents (
        guard_id uuid not null references guards(id) on delete cascade,
        kind text not null check (kind in ('portrait','id')),
        mime text not null check (mime in ('image/jpeg','image/png','application/pdf')),
        data bytea not null,
        created_at timestamptz not null default now(),
        primary key (guard_id, kind)
      )`,
      `alter table guard_profiles enable row level security`,
      `alter table guard_documents enable row level security`,
    ],
  },
  {
    id: '010_guard_bookings_and_tracking',
    statements: [
      // A booking for guards can say when on the day it starts and for how long.
      `alter table bookings add column start_time time`,
      `alter table bookings add column duration_hours integer check (duration_hours is null or duration_hours between 1 and 720)`,
      // A booking can have several guards. bookings.assigned_guard_id stays as the first of them.
      `create table booking_guards (
        booking_id uuid not null references bookings(id) on delete cascade,
        guard_id uuid not null references guards(id),
        primary key (booking_id, guard_id)
      )`,
      `create index booking_guards_guard on booking_guards (guard_id)`,
      `insert into booking_guards (booking_id, guard_id) select id, assigned_guard_id from bookings where assigned_guard_id is not null`,
      // Only the latest position of a guard who is on a job. No movement history is kept.
      `create table guard_locations (
        guard_id uuid primary key references guards(id) on delete cascade,
        lat double precision not null check (lat between -90 and 90),
        lng double precision not null check (lng between -180 and 180),
        accuracy_m real,
        at timestamptz not null default now()
      )`,
      `alter table booking_guards enable row level security`,
      `alter table guard_locations enable row level security`,
    ],
  },
];
