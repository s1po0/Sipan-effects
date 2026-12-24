-- Waiting rooms are private: only the host can read them by id.
-- Joining uses the validate-move Edge Function (service role), so guests do not
-- need SELECT access to waiting rooms or their codes.
drop policy if exists "newroz_games_read" on public.newroz_games;
create policy "newroz_games_read" on public.newroz_games
  for select to authenticated
  using (
    white_player_id = auth.uid()
    or black_player_id = auth.uid()
  );
