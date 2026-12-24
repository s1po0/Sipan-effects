-- Newroz Chess: online rooms, server-validated moves, RLS and Realtime.

create table if not exists public.newroz_games (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(code) between 4 and 12),
  white_player_id uuid not null references auth.users(id) on delete cascade,
  black_player_id uuid references auth.users(id) on delete cascade,
  pgn text not null default '',
  fen text not null default 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  status text not null default 'waiting' check (status in ('waiting', 'playing', 'finished')),
  winner text check (winner in ('w', 'b', 'draw')),
  win_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.newroz_moves (
  id bigint generated always as identity primary key,
  game_id uuid not null references public.newroz_games(id) on delete cascade,
  ply integer not null check (ply > 0),
  san text not null,
  from_sq text not null check (char_length(from_sq) = 2),
  to_sq text not null check (char_length(to_sq) = 2),
  promotion text check (promotion in ('q', 'r', 'b', 'n')),
  player_id uuid not null references auth.users(id) on delete cascade,
  fen text not null,
  created_at timestamptz not null default now(),
  unique (game_id, ply)
);

create index if not exists newroz_games_code_idx on public.newroz_games (code);
create index if not exists newroz_moves_game_idx on public.newroz_moves (game_id, ply);

-- Row Level Security: participants can read; ALL writes go through the
-- validate-move Edge Function (service role), so clients cannot forge moves.
alter table public.newroz_games enable row level security;
alter table public.newroz_moves enable row level security;

drop policy if exists "newroz_games_read" on public.newroz_games;
create policy "newroz_games_read" on public.newroz_games
  for select to authenticated
  using (
    white_player_id = auth.uid()
    or black_player_id = auth.uid()
    or (status = 'waiting' and black_player_id is null)
  );

drop policy if exists "newroz_moves_read" on public.newroz_moves;
create policy "newroz_moves_read" on public.newroz_moves
  for select to authenticated
  using (
    exists (
      select 1 from public.newroz_games g
      where g.id = newroz_moves.game_id
        and (g.white_player_id = auth.uid() or g.black_player_id = auth.uid())
    )
  );

-- Realtime publication
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'newroz_games') then
    alter publication supabase_realtime add table public.newroz_games;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'newroz_moves') then
    alter publication supabase_realtime add table public.newroz_moves;
  end if;
end $$;

alter table public.newroz_games replica identity full;
alter table public.newroz_moves replica identity full;

-- Frictionless two-device play with anonymous auth (best-effort if allowed by plan).
do $$
begin
  update auth.config set external_anonymous_users_enabled = true;
exception when others then null;
end $$;
