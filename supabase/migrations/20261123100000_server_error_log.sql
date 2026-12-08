-- Every API route goes through withAuth() (lib/auth.ts). It now catches
-- any exception the handler throws, logs it here, and returns a clean
-- {ok:false, reason:'server_error', message} JSON response instead of
-- letting Next.js produce a raw HTML 500 page the client can't parse.
-- user_id is nullable (not every failure happens mid-request for a known
-- user) and on delete set null so a deleted account doesn't wipe its
-- error history.

create table public.server_error_log (
  id         bigint generated always as identity primary key,
  route      text not null,
  user_id    uuid references public.users (id) on delete set null,
  message    text not null,
  details    jsonb,
  created_at timestamptz not null default now()
);
alter table public.server_error_log enable row level security;
create index server_error_log_created_at_idx on public.server_error_log (created_at desc);
