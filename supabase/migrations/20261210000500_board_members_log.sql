-- Who is on the junta decides who sees which house filed each report, so every
-- change to board_members is logged, whoever makes it (staff in the roster, or
-- someone with direct database access, logged as "Sistema").

create function public.board_members_audit()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op in ('DELETE', 'UPDATE') then
    perform public.log_event(public.current_actor(), 'board.member_removed',
      jsonb_build_object('house', (select h.code from public.houses h where h.id = old.house_id)));
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.log_event(public.current_actor(), 'board.member_added',
      jsonb_build_object('house', (select h.code from public.houses h where h.id = new.house_id)));
  end if;
  return null;
end;
$$;

create trigger board_members_audit
  after insert or update or delete on public.board_members
  for each row execute function public.board_members_audit();

-- Staff add and remove houses; moving a row to another house is not a thing.
revoke update on public.board_members from authenticated, anon;
