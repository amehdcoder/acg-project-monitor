alter table public.chat_messages add column if not exists is_forwarded boolean not null default false;

create table public.chat_starred_messages (
  user_id uuid not null default auth.uid(),
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, message_id)
);
grant select, insert, delete on public.chat_starred_messages to authenticated;
grant all on public.chat_starred_messages to service_role;
alter table public.chat_starred_messages enable row level security;
create policy "People see their own starred messages" on public.chat_starred_messages for select to authenticated using (user_id = auth.uid());
create policy "People star messages in their chats" on public.chat_starred_messages for insert to authenticated
  with check (user_id = auth.uid() and public.is_active(auth.uid()) and exists (
    select 1 from public.chat_messages m where m.id = message_id and public.is_chat_group_member(auth.uid(), m.chat_group_id)));
create policy "People remove their own stars" on public.chat_starred_messages for delete to authenticated using (user_id = auth.uid());

-- The doorbell for things that hang off a message: the ring carries nothing.
create or replace function public.ring_chat_bell_for_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare g uuid; m uuid;
begin
  if TG_OP = 'DELETE' then m := OLD.message_id; else m := NEW.message_id; end if;
  select c.chat_group_id into g from public.chat_messages c where c.id = m;
  if g is null then return null; end if;
  begin
    perform realtime.send('{}'::jsonb, TG_ARGV[0], 'chat:' || g::text, true);
  exception when others then null;
  end;
  return null;
end $$;
revoke all on function public.ring_chat_bell_for_message() from public, anon, authenticated;

create trigger ring_chat_bell_reactions after insert or update or delete on public.message_reactions
  for each row execute function public.ring_chat_bell_for_message('chat_changed');
create trigger ring_chat_bell_poll_votes after insert or update or delete on public.chat_poll_votes
  for each row execute function public.ring_chat_bell_for_message('chat_changed');
create trigger ring_chat_bell_event_rsvps after insert or update or delete on public.chat_event_rsvps
  for each row execute function public.ring_chat_bell_for_message('chat_changed');
create trigger ring_chat_bell_read after insert or update on public.message_read_receipts
  for each row execute function public.ring_chat_bell_for_message('read_changed');
create trigger ring_chat_bell_typing after insert or update or delete on public.typing_indicators
  for each row execute function public.ring_chat_bell('typing_changed');

-- How far each member has read a chat. Runs as the asker, so the chat's own rules decide what it may answer.
create or replace function public.chat_read_marks(_group uuid)
returns table (user_id uuid, read_to timestamptz)
language sql stable security invoker set search_path = '' as $$
  select r.user_id, max(m.created_at)
  from public.message_read_receipts r
  join public.chat_messages m on m.id = r.message_id
  where m.chat_group_id = _group
  group by r.user_id
$$;
revoke all on function public.chat_read_marks(uuid) from public, anon;
grant execute on function public.chat_read_marks(uuid) to authenticated, service_role;

create index if not exists chat_messages_group_created_idx on public.chat_messages (chat_group_id, created_at desc);