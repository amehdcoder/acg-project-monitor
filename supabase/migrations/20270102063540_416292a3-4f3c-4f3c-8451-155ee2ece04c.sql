drop index if exists public.chat_messages_group_created_idx;
create index if not exists chat_starred_messages_message_idx on public.chat_starred_messages (message_id);
drop policy "People see their own starred messages" on public.chat_starred_messages;
drop policy "People star messages in their chats" on public.chat_starred_messages;
drop policy "People remove their own stars" on public.chat_starred_messages;
create policy "People see their own starred messages" on public.chat_starred_messages for select to authenticated using (user_id = (select auth.uid()));
create policy "People star messages in their chats" on public.chat_starred_messages for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_active((select auth.uid())) and exists (
    select 1 from public.chat_messages m where m.id = message_id and public.is_chat_group_member((select auth.uid()), m.chat_group_id)));
create policy "People remove their own stars" on public.chat_starred_messages for delete to authenticated using (user_id = (select auth.uid()));