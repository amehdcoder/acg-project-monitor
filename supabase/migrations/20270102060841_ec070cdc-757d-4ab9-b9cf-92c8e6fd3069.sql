-- Reports of a chat message and people a member has blocked (phone Chat tab).
create table public.chat_reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  reporter_id uuid not null default auth.uid(),
  reason text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now(),
  unique (message_id, reporter_id)
);
grant select, insert on public.chat_reports to authenticated;
grant all on public.chat_reports to service_role;
alter table public.chat_reports enable row level security;
create policy "Members report messages they can see" on public.chat_reports for insert to authenticated
  with check (
    reporter_id = auth.uid()
    and public.is_active(auth.uid())
    and exists (select 1 from public.chat_messages m where m.id = message_id and public.user_can_access_chat_group(auth.uid(), m.chat_group_id))
  );
create policy "Reporters and administrators read reports" on public.chat_reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_admin(auth.uid()));

create table public.chat_blocks (
  blocker_id uuid not null default auth.uid(),
  blocked_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
grant select, insert, delete on public.chat_blocks to authenticated;
grant all on public.chat_blocks to service_role;
alter table public.chat_blocks enable row level security;
create policy "People manage their own blocks" on public.chat_blocks for all to authenticated
  using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

-- Doorbell: tells the members of a chat group that its messages or its call changed. Carries no data.
create or replace function public.ring_chat_bell() returns trigger
language plpgsql security definer set search_path = '' as $$
declare g uuid;
begin
  if TG_OP = 'DELETE' then g := OLD.chat_group_id; else g := NEW.chat_group_id; end if;
  begin
    perform realtime.send('{}'::jsonb, TG_ARGV[0], 'chat:' || g::text, true);
  exception when others then null;
  end;
  return null;
end $$;
revoke execute on function public.ring_chat_bell() from public, anon, authenticated;

create trigger chat_messages_bell after insert or update or delete on public.chat_messages
  for each row execute function public.ring_chat_bell('chat_changed');
create trigger active_calls_bell after insert or update or delete on public.active_calls
  for each row execute function public.ring_chat_bell('call_changed');

drop policy if exists "Topic-scoped realtime read" on realtime.messages;
create policy "Topic-scoped realtime read"
on realtime.messages for select to authenticated
using (
  case
    when realtime.topic() like 'proximity-chat-%' then exists (
      select 1 from public.proximity_conversations c
      where c.id = (nullif(substring(realtime.topic(), 'proximity-chat-(.*)'), ''))::uuid
        and (c.user_a = auth.uid() or c.user_b = auth.uid())
    )
    when realtime.topic() like 'proximity-inbox-%' then realtime.topic() = ('proximity-inbox-' || auth.uid()::text)
    when realtime.topic() like 'presence:project:%' then public.can_access_presence_topic(realtime.topic())
    when realtime.topic() ~ '^chat:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then public.is_chat_group_member(auth.uid(), substring(realtime.topic() from 6)::uuid)
    else false
  end
);