-- 커피챗 신청이 저장되면 Edge Function(notify-coffee-chat)이 Gmail 로 알린다.
create extension if not exists pg_net;
alter table public.coffee_chats add column if not exists notified_at timestamptz; -- 알림 메일을 보낸 시각

create or replace function public.notify_coffee_chat() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(
    url := 'https://hvscpwbzarweufskeupt.supabase.co/functions/v1/notify-coffee-chat',
    body := jsonb_build_object('id', new.id),
    timeout_milliseconds := 15000
  );
  return new;
exception when others then
  return new; -- 알림이 실패해도 신청 저장은 막지 않는다
end $$;
revoke execute on function public.notify_coffee_chat() from public, anon, authenticated;

drop trigger if exists coffee_chats_notify on public.coffee_chats;
create trigger coffee_chats_notify after insert on public.coffee_chats for each row execute function public.notify_coffee_chat();
