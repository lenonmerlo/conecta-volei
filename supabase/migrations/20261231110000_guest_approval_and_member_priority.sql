begin;

alter table public.game_registrations
  add column if not exists guest_approval_status text not null default 'pending'
    check (guest_approval_status in ('pending', 'approved', 'rejected')),
  add column if not exists guest_approved_by uuid references public.players(id),
  add column if not exists guest_approved_at timestamptz;

-- Future/current guest registrations must be evaluated under the new rules.
-- Historical games and original registration timestamps remain preserved.
update public.game_registrations gr
set slot = 'guests', guest_approval_status = 'pending',
    guest_approved_by = null, guest_approved_at = null
from public.games g
where g.id = gr.game_id
  and g.date >= (now() at time zone 'America/Sao_Paulo')::date
  and gr.left_at is null
  and (gr.player_id is null or exists (
    select 1 from public.players p where p.id = gr.player_id and p.type = 'guest'
  ));

create or replace function public.enforce_registration_participation_rules()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  player_kind text;
  match_day text;
  match_date date;
  release_at timestamptz;
  guest_row boolean;
begin
  select p.type into player_kind from public.players p where p.id = new.player_id;
  guest_row := new.player_id is null or player_kind = 'guest';

  -- This rejects the legacy "register another member" payload. It does not
  -- authenticate the browser: the legacy app still uses an anonymous API role.
  if not guest_row and new.invited_by is not null and new.invited_by <> new.player_id then
    if tg_op = 'INSERT' then
      raise exception 'Cada membro deve fazer sua própria inscrição.';
    elsif new.player_id is distinct from old.player_id or new.invited_by is distinct from old.invited_by then
      raise exception 'Cada membro deve fazer sua própria inscrição.';
    end if;
  end if;

  if not guest_row then return new; end if;

  if new.guest_approval_status in ('approved', 'rejected') then
    if not exists (
      select 1 from public.players approver
      where approver.id = new.guest_approved_by
        and approver.status = 'active'
        and approver.whatsapp in (
          '27997343401', '27999272688', '27999157866', '27999362306',
          '27999519575', '27999063039', '21998010228'
        )
    ) then
      raise exception 'É necessário identificar um administrador ativo para avaliar o convidado.';
    end if;
    if tg_op = 'INSERT' then
      new.guest_approved_at := now();
    elsif new.guest_approval_status is distinct from old.guest_approval_status then
      new.guest_approved_at := now();
    end if;
  end if;

  if new.left_at is not null then return new; end if;
  if new.guest_approval_status = 'rejected' then
    raise exception 'Convidado recusado não pode permanecer em uma lista ativa.';
  end if;

  if new.slot in ('main', 'waitlist') then
    if new.guest_approval_status <> 'approved' or new.guest_approved_at is null then
      raise exception 'O convidado precisa da aprovação de um administrador para esta partida.';
    end if;

    select g.day, g.date into match_day, match_date
    from public.games g where g.id = new.game_id for update;
    release_at := (match_date + time '06:00:00') at time zone 'America/Sao_Paulo';
    if now() < release_at then
      raise exception 'Convidados só podem entrar na lista a partir das 6h do dia da partida (Brasília).';
    end if;

    if new.slot = 'main' and exists (
      select 1
      from public.game_registrations waiting
      join public.players member on member.id = waiting.player_id
      join public.games wg on wg.id = waiting.game_id
      where waiting.left_at is null and waiting.slot = 'waitlist'
        and member.type = 'member'
        and member.status not in ('inactive', 'blocked', 'suspended', 'pending')
        and (waiting.game_id = new.game_id or (match_day = 'sunday' and wg.day = match_day and wg.date = match_date))
    ) then
      raise exception 'Membros na lista de espera têm prioridade sobre convidados.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_registration_participation_rules on public.game_registrations;
create trigger enforce_registration_participation_rules
before insert or update of player_id, invited_by, slot, left_at,
  guest_approval_status, guest_approved_by, guest_approved_at
on public.game_registrations
for each row execute function public.enforce_registration_participation_rules();

comment on column public.game_registrations.guest_approval_status is
'Approval for this game only. Guests require approval and cannot leave guests before 06h America/Sao_Paulo on game day.';

notify pgrst, 'reload schema';
commit;
