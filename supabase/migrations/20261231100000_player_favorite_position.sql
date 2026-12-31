alter table public.players
  add column if not exists favorite_position text
  check (favorite_position in ('setter', 'attacker', 'libero', 'all-around'));
