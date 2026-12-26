import { Fragment, useMemo, useState, type FormEvent } from 'react';
import { useLang } from '../lib/i18n';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';

/** 커피챗: 음료 = 대화 주제. IMBY만의 장치는 '메뉴판'과 '영수증' 두 군데에만. */
const MENU = [
  { id: 'americano', name: 'Americano', kr: '아메리카노', topic: '광고·업계 이야기', desc: '에이전시의 하루, 광고를 업으로 삼는다는 것.', topicEn: 'Advertising & the industry', descEn: 'A day at an agency, and what it means to make ads for a living.' },
  { id: 'latte', name: 'Latte', kr: '라떼', topic: '협업·프로젝트 탐색', desc: '브리프는 없지만 뭔가 같이 해보고 싶을 때.', topicEn: 'Exploring a collaboration', descEn: 'No brief yet, but you want to make something together.' },
  { id: 'ade', name: 'Lime Ade', kr: '라임 에이드', topic: '아이디어 잼', desc: '각자 꽂힌 아이디어를 들고 와서 30분 동안 굴려봅니다.', topicEn: 'Idea jam', descEn: 'Bring the idea you can’t stop thinking about and we’ll riff on it for 30 minutes.' },
  { id: 'tea', name: 'Earl Grey', kr: '얼그레이', topic: 'IMBY 합류 고민', desc: '함께 일하는 건 어떤지, 어떤 사람을 찾는지.', topicEn: 'Thinking of joining IMBY', descEn: 'What it’s like to work with us, and who we’re looking for.' },
] as const;
type MenuId = (typeof MENU)[number]['id'];
const SLOTS = ['오전', '점심', '오후', '저녁'];
const SLOTS_EN: Record<string, string> = { 오전: 'AM', 점심: 'Lunch', 오후: 'PM', 저녁: 'Eve' };

function nextWeekdays(n: number, en = false) {
  const out: { key: string; label: string; dow: string }[] = [];
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const dows = en ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : ['일', '월', '화', '수', '목', '금', '토'];
  while (out.length < n) {
    const day = d.getDay();
    if (day !== 0 && day !== 6) {
      const m = d.getMonth() + 1, dd = d.getDate();
      out.push({ key: `${d.getFullYear()}-${String(m).padStart(2, '0')}-${String(dd).padStart(2, '0')}`, label: `${m}.${dd}`, dow: dows[day] });
    }
    d.setDate(d.getDate() + 1);
  }
  return out;
}

export function CoffeeChatForm() {
  const { lang, t } = useLang();
  const days = useMemo(() => nextWeekdays(10, lang === 'en'), [lang]);
  const slotLabel = (s: string) => t(s, SLOTS_EN[s] ?? s);
  const [menu, setMenu] = useState<MenuId>('americano');
  const [slots, setSlots] = useState<string[]>([]);
  const [mode, setMode] = useState<'offline' | 'online'>('offline');
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [err, setErr] = useState('');
  const [receipt, setReceipt] = useState<{ no: string; name: string } | null>(null);
  const m = MENU.find((x) => x.id === menu)!;
  const modeLabel = (md: 'offline' | 'online') => (md === 'offline' ? t('오프라인 · 서울', 'In person · Seoul') : t('온라인 · 화상', 'Online · Video'));
  // 고른 시간을 날짜 순으로
  // 요약은 날짜마다 한 줄 — 많이 골라도 길어지지 않게
  const picked = days.map((d) => ({ key: d.key, label: `${d.label} ${d.dow} ${SLOTS.filter((s) => slots.includes(`${d.key} ${s}`)).map(slotLabel).join(' · ')}`, n: SLOTS.filter((s) => slots.includes(`${d.key} ${s}`)).length })).filter((p) => p.n > 0);

  const toggleSlot = (k: string) => setSlots((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]));

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.get('website')) return;
    const name = String(f.get('name') || '').trim();
    const email = String(f.get('email') || '').trim();
    if (!name || !email) return setErr(t('이름과 이메일은 필수입니다.', 'Name and email are required.'));
    if (slots.length === 0) return setErr(t('가능한 시간을 하나 이상 선택해 주세요.', 'Please pick at least one time slot.'));
    if (!f.get('agree')) return setErr(t('개인정보 수집·이용에 동의해 주세요.', 'Please agree to the use of your personal information.'));
    setErr('');
    setState('sending');
    const { error } = await supabase.from('coffee_chats').insert({
      menu, name, email, mode, preferred_slots: slots,
      affiliation: String(f.get('affiliation') || '').trim() || null,
      phone: String(f.get('phone') || '').trim() || null,
      message: String(f.get('message') || '').trim() || null,
    });
    if (error) {
      setState('error');
      return setErr(t('신청이 접수되지 않았습니다. 잠시 후 다시 시도해 주세요.', 'Your request didn’t go through. Please try again shortly.'));
    }
    setReceipt({ no: String(Math.floor(1000 + Math.random() * 9000)), name });
    setState('done');
  };

  return (
    <>
      {state === 'done' && receipt ? (
        <section className="wrap cc-done">
          <div className="receipt" role="status">
            <p className="t-cap">IMBY Coffee Bar</p>
            <p className="t-xxs">In My BackYard, Seoul</p>
            <hr />
            <p className="receipt__no">No. {receipt.no}</p>
            <div className="receipt__row"><span>{t(m.kr, m.name)} — {t(m.topic, m.topicEn)}</span><span>₩0</span></div>
            <div className="receipt__row"><span>{modeLabel(mode)}</span><span>30min</span></div>
            <div className="receipt__row"><span>{t('희망 시간', 'Time slots')}</span><span>{slots.length}</span></div>
            <hr />
            <div className="receipt__row receipt__total"><span>TOTAL</span><span>₩0</span></div>
            <p className="t-xxs">{t(<>{receipt.name}님, 신청이 접수되었습니다.<br />메일로 시간을 확정해 드릴게요.</>, <>Thanks, {receipt.name}. We got your request.<br />We’ll confirm the time by email.</>)}</p>
          </div>
          <Link to="/work" className="pill pill--lg">{t('Work 보기', 'See our work')}</Link>
        </section>
      ) : (
        <form className="wrap ct ccf" onSubmit={submit} noValidate>
          <aside className="ct__aside">
            <h2 className="ct__h">{t(<>30분,<br />커피는 저희가 삽니다.</>, <>30 minutes.<br />Coffee’s on us.</>)}</h2>
            <p className="ct__lead">{t('메뉴를 고르면 대화 주제가 정해집니다.', 'The drink you pick sets the topic.')}</p>
            {/* 고른 내용이 바로 적히는 주문서 */}
            <dl className="ccf__order" aria-live="polite">
              <div><dt>{t('메뉴', 'Menu')}</dt><dd>{t(m.kr, m.name)}<em>{t(m.topic, m.topicEn)}</em></dd></div>
              <div><dt>{t('방식', 'Format')}</dt><dd>{modeLabel(mode)}</dd></div>
              <div><dt>{t('시간', 'Time')}</dt><dd>{picked.length ? picked.map((p) => <span key={p.key} className="tnum">{p.label}</span>) : <span className="g2">{t('아직 고르지 않았어요', 'Not picked yet')}</span>}</dd></div>
            </dl>
          </aside>

          <div className="ct__form">
            <fieldset className="ct__step"><span className="ct__no tnum" aria-hidden="true">01</span>
              <p className="ct__q">{t('메뉴', 'Menu')} <span>{t('대화 주제', 'Your topic')}</span></p>
              <ul className="ccf__menu" role="radiogroup" aria-label={t('대화 주제', 'Topic')}>
                {MENU.map((x) => (
                  <li key={x.id}>
                    <button type="button" role="radio" aria-checked={menu === x.id} className={menu === x.id ? 'is-on' : ''} onClick={() => setMenu(x.id)}>
                      <strong>{t(x.kr, x.name)}</strong>
                      <span>{t(x.topic, x.topicEn)}<em>{t(x.desc, x.descEn)}</em></span>
                    </button>
                  </li>
                ))}
              </ul></fieldset>

            <fieldset className="ct__step"><span className="ct__no tnum" aria-hidden="true">02</span>
              <p className="ct__q">{t('방식', 'Format')}</p>
              <div className="chips" role="radiogroup" aria-label={t('만남 방식', 'Format')}>
                {(['offline', 'online'] as const).map((md) => (
                  <button type="button" key={md} role="radio" aria-checked={mode === md} className={`chip ${mode === md ? 'is-on' : ''}`} onClick={() => setMode(md)}>{modeLabel(md)}</button>
                ))}
              </div></fieldset>

            <fieldset className="ct__step"><span className="ct__no tnum" aria-hidden="true">03</span>
              <p className="ct__q">{t('가능한 시간', 'When you’re free')} <span className="tnum">{t('원하는 만큼 선택', 'Pick as many as you like')}{slots.length > 0 && ` · ${t(`${slots.length}개`, `${slots.length} selected`)}`}</span></p>
              {/* 날짜 × 시간대 표. 좁은 화면에서는 5일씩 두 줄로 나뉜다 */}
              <div className="ccf__cal">
                {[days.slice(0, 5), days.slice(5)].map((week) => (
                  <div key={week[0].key} className="ccf__week">
                    <span className="ccf__slot" aria-hidden="true" />
                    {week.map((d) => <p key={d.key} className="ccf__date" aria-hidden="true"><b className="tnum">{d.label}</b>{d.dow}</p>)}
                    {SLOTS.map((s) => (
                      <Fragment key={s}>
                        <span className="ccf__slot" aria-hidden="true">{slotLabel(s)}</span>
                        {week.map((d) => {
                          const k = `${d.key} ${s}`;
                          const on = slots.includes(k);
                          return <button type="button" key={k} className={`ccf__cell ${on ? 'is-on' : ''}`} aria-pressed={on} aria-label={`${d.label} ${d.dow} ${slotLabel(s)}`} onClick={() => toggleSlot(k)} />;
                        })}
                      </Fragment>
                    ))}
                  </div>
                ))}
              </div></fieldset>

            <fieldset className="ct__step"><span className="ct__no tnum" aria-hidden="true">04</span>
              <p className="ct__q">{t('신청자 정보', 'About you')}</p>
              <div className="fields">
                <label className="field"><span className="field__l">{t('이름 *', 'Name *')}</span><input name="name" required autoComplete="name" maxLength={60} /></label>
                <label className="field"><span className="field__l">{t('소속 / 하는 일', 'Company / What you do')}</span><input name="affiliation" maxLength={120} /></label>
                <label className="field"><span className="field__l">{t('이메일 *', 'Email *')}</span><input name="email" type="email" required autoComplete="email" maxLength={200} /></label>
                <label className="field"><span className="field__l">{t('연락처', 'Phone')}</span><input name="phone" type="tel" autoComplete="tel" maxLength={30} /></label>
                <label className="field field--full"><span className="field__l">{t('미리 나누고 싶은 이야기', 'Anything we should know beforehand')}</span><textarea name="message" rows={3} maxLength={2000} /></label>
                <input className="hp" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
              </div></fieldset>

            <div className="ct__send">
              <label className="agree"><input type="checkbox" name="agree" /> <span>{t('일정 조율을 위한 개인정보(이름, 이메일, 연락처) 수집·이용에 동의합니다.', 'I agree to IMBY using my name, email and phone number to schedule this chat.')}</span></label>
              {err && <p className="ct__err" role="alert">{err}</p>}
              <button className="pill pill--lg" disabled={state === 'sending'}>{state === 'sending' ? t('신청 중…', 'Sending…') : t(`${m.kr} 주문하기`, `Order ${m.name}`)}</button>
            </div>
          </div>
        </form>
      )}
    </>
  );
}
