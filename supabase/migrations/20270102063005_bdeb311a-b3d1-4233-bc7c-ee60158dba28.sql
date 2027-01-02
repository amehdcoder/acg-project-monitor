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
    when realtime.topic() ~ '^webrtc-call-call-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then public.is_chat_group_member(auth.uid(), substring(realtime.topic() from 18)::uuid)
    else false
  end
);

drop policy if exists "Topic-scoped realtime write" on realtime.messages;
create policy "Topic-scoped realtime write"
on realtime.messages for insert to authenticated
with check (
  case
    when realtime.topic() like 'proximity-chat-%' then exists (
      select 1 from public.proximity_conversations c
      where c.id = (nullif(substring(realtime.topic(), 'proximity-chat-(.*)'), ''))::uuid
        and (c.user_a = auth.uid() or c.user_b = auth.uid())
    )
    when realtime.topic() like 'proximity-inbox-%' then realtime.topic() = ('proximity-inbox-' || auth.uid()::text)
    when realtime.topic() like 'presence:project:%' then public.can_access_presence_topic(realtime.topic())
    when realtime.topic() ~ '^webrtc-call-call-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then public.is_chat_group_member(auth.uid(), substring(realtime.topic() from 18)::uuid)
    else false
  end
);