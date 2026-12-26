// notify-coffee-chat — 커피챗 신청이 저장되면 DB 트리거가 신청 id 로 부른다. Gmail(SMTP)로 알림 메일을 보낸다.
// 필요한 Secrets: GMAIL_USER(보내는 Gmail), GMAIL_APP_PASSWORD(구글 앱 비밀번호). NOTIFY_TO(받는 주소)는 없으면 GMAIL_USER.
// 누구나 부를 수 있지만 id 만 받고 내용은 DB에서 읽으며, 신청 한 건에 메일은 한 번만 나간다.
import { createClient } from 'npm:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6.9.16';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const MENU: Record<string, string> = {
  americano: '아메리카노 · 광고·업계 이야기', latte: '라떼 · 협업·프로젝트 탐색', ade: '라임 에이드 · 아이디어 잼', tea: '얼그레이 · IMBY 합류 고민',
};
const oneLine = (v: unknown) => String(v ?? '').replace(/[\r\n]+/g, ' ').trim();

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const { id } = await req.json().catch(() => ({}));
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'bad id' }, 400);

  const user = Deno.env.get('GMAIL_USER'), pass = Deno.env.get('GMAIL_APP_PASSWORD')?.replace(/\s/g, '');
  if (!user || !pass) return json({ error: 'GMAIL_USER / GMAIL_APP_PASSWORD not set' }, 503);

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  // 먼저 보냄 표시를 해서 같은 신청으로 두 번 보내지 않는다
  const { data: r, error } = await db.from('coffee_chats').update({ notified_at: new Date().toISOString() })
    .eq('id', id).is('notified_at', null).select('*').maybeSingle();
  if (error) { console.error(error.message); return json({ error: 'db' }, 500); }
  if (!r) return json({ ok: true, skipped: true });

  const rows = [
    ['이름', r.name], ['소속', r.affiliation], ['이메일', r.email], ['연락처', r.phone],
    ['메뉴', MENU[r.menu] ?? r.menu], ['방식', r.mode === 'online' ? '온라인 · 화상' : '오프라인 · 서울'],
    ['희망 시간', (r.preferred_slots ?? []).join(', ')],
  ].filter(([, v]) => v).map(([k, v]) => `${k}: ${oneLine(v)}`);
  const text = `${rows.join('\n')}${r.message ? `\n\n미리 나누고 싶은 이야기\n${r.message}` : ''}\n\n이 메일에 답장하면 신청자에게 바로 갑니다.\n관리자: https://inmybackyard.kr/admin`;

  try {
    const mail = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass } });
    await mail.sendMail({
      from: { name: 'IMBY 커피챗', address: user }, to: Deno.env.get('NOTIFY_TO') || user, replyTo: { name: oneLine(r.name), address: r.email },
      subject: `[커피챗] ${oneLine(r.name)}님이 신청했어요`, text,
    });
  } catch (e) {
    console.error('mail failed:', (e as Error).message);
    await db.from('coffee_chats').update({ notified_at: null }).eq('id', id);
    return json({ error: 'mail failed' }, 502);
  }
  return json({ ok: true });
});
