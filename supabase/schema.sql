-- Initial schema for the Two of Us starter app.
-- IMPORTANT: This starter uses a shared room code as a lightweight join gate.
-- For a public production launch, add server-side room-code verification (Edge Function)
-- and stricter membership-based RLS. Never put a Supabase service-role key in the browser.

create extension if not exists pgcrypto;

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  created_at timestamptz not null default now()
);

create table if not exists public.room_members (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  player_name text not null,
  created_at timestamptz not null default now(),
  unique(room_id, player_name)
);

create table if not exists public.prompts (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  sender text not null,
  kind text not null check (kind in ('truth','dare')),
  prompt text not null check (char_length(prompt) between 1 and 500),
  status text not null default 'pending' check (status in ('pending','answered','skipped')),
  answer text,
  answer_audio_url text,
  answered_by text,
  created_at timestamptz not null default now()
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  sender text not null,
  message text not null check (char_length(message) between 1 and 2000),
  created_at timestamptz not null default now()
);

alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.prompts enable row level security;
alter table public.chat_messages enable row level security;

-- These permissive policies are intended ONLY for a private prototype with an
-- unguessable room code. They do not provide strong authentication. Harden before launch.
create policy "prototype read rooms" on public.rooms for select to anon, authenticated using (true);
create policy "prototype read members" on public.room_members for select to anon, authenticated using (true);
create policy "prototype join members" on public.room_members for insert to anon, authenticated with check (true);
create policy "prototype update members" on public.room_members for update to anon, authenticated using (true) with check (true);
create policy "prototype read prompts" on public.prompts for select to anon, authenticated using (true);
create policy "prototype send prompts" on public.prompts for insert to anon, authenticated with check (true);
create policy "prototype update prompts" on public.prompts for update to anon, authenticated using (true) with check (true);
create policy "prototype read chat" on public.chat_messages for select to anon, authenticated using (true);
create policy "prototype send chat" on public.chat_messages for insert to anon, authenticated with check (true);

-- Enable Realtime for shared prompts and chat.
alter publication supabase_realtime add table public.prompts;
alter publication supabase_realtime add table public.chat_messages;

-- Create a Storage bucket named voice-answers in the Supabase dashboard.
-- For prototype testing, configure its read/insert policies for anon users.
-- Public URLs mean anyone possessing the URL may access an audio answer.
