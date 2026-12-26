import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { useLang } from '../lib/i18n';
import { prefersReducedMotion } from '../lib/motion';

/**
 * 네모 커서와 스티커 메모 (마우스가 있는 화면에서만).
 * 빈 곳을 끌면 사각형이 그려지고, 손을 떼면 Windows 스티커 메모처럼 바로 적을 수 있는 메모가 된다.
 * 메모와 메일 주소는 방문자의 브라우저에만 저장한다. 보내기는 본인의 메일 창을 내용이 채워진 채로 연다.
 */
type Note = { id: string; x: number; y: number; w: number; h: number; color: string; html: string };
type Box = { x: number; y: number; w: number; h: number };

const COLORS = ['yellow', 'green', 'pink', 'purple', 'blue', 'gray', 'charcoal'];
const COLORS_KR: Record<string, string> = { yellow: '노랑', green: '초록', pink: '분홍', purple: '보라', blue: '파랑', gray: '회색', charcoal: '검정' };
const MIN_W = 240, MIN_H = 200, BAR = 32;
const NOTES_KEY = 'imby-notes', MAIL_KEY = 'imby-notes-mail', HINT_KEY = 'imby-notes-hint';
// 여기서 시작한 드래그는 원래 하던 일(누르기·입력·글자 선택·로고 던지기)을 한다
const KEEP = 'a, button, input, textarea, select, label, summary, iframe, video[controls], p, dd, [contenteditable], [role="button"], .lp__item, .wdc, .sn';
const IDLE_MS = 2000; // 마우스가 이만큼 멈춰 있으면 문구를 다시 띄운다
const FINE = '(hover: hover) and (pointer: fine)';

const read = <T,>(k: string, fallback: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? '') as T; } catch { return fallback; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장이 막힌 브라우저 */ } };
const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), Math.max(a, b));
const inView = (n: Note): Note => ({ ...n, x: clamp(n.x, 0, innerWidth - 80), y: clamp(n.y, 0, innerHeight - BAR) });
const place = (b: Box): Box => {
  const w = Math.max(b.w, MIN_W), h = Math.max(b.h, MIN_H);
  return { w, h, x: clamp(b.x, 0, innerWidth - w), y: clamp(b.y, 0, innerHeight - h) };
};

/** 자판을 치는 순서: '떠' → 'ㄸ', '떠' / '른' → 'ㄹ', '르', '른' */
const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
function keystrokes(text: string) {
  const out: string[] = [];
  let done = '';
  for (const ch of text) {
    const code = ch.charCodeAt(0) - 0xac00;
    if (code >= 0 && code < 11172) {
      out.push(done + INITIALS[Math.floor(code / 588)]);
      if (code % 28) out.push(done + String.fromCharCode(0xac00 + code - (code % 28)));
    }
    done += ch;
    out.push(done);
  }
  return out;
}

/** 커서 옆 문구: 커서가 처음 나타날 때 타자 치듯 묻고, 다음 줄이 위에서 밀고 내려온다. 첫인사는 한 번만 하고, 그 뒤에는 마우스가 잠시 멈췄을 때 다시 묻는다 */
function Hint({ ask, tell, start, onSeen }: { ask: string; tell: string; start: boolean; onSeen: () => void }) {
  const [shown, setShown] = useState('');
  const [step, setStep] = useState<'type' | 'tell' | 'gone'>('type');
  useEffect(() => {
    if (!start) return;
    const still = prefersReducedMotion();
    const steps = still ? [ask] : keystrokes(ask);
    let i = 0, timer = 0;
    const wait = (fn: () => void, ms: number) => { timer = window.setTimeout(fn, ms); };
    const next = () => {
      setShown(steps[i]);
      if (++i < steps.length) wait(next, steps[i - 1].endsWith(' ') ? 130 : 35 + Math.random() * 55);
      else wait(() => { setStep('tell'); wait(() => { setStep('gone'); wait(onSeen, 400); }, 3200); }, 500);
    };
    setStep('type');
    wait(next, 350);
    return () => window.clearTimeout(timer);
  }, [ask, start, onSeen]);
  return (
    <span className={`sq__hint is-${step}`}>
      <em>{shown}{shown && step === 'type' && <b />}</em>
      <em>{tell}</em>
    </span>
  );
}

function openMail(to: string, text: string) {
  const subject = `메모: ${text.split('\n')[0].slice(0, 40)}`;
  void navigator.clipboard?.writeText(text).catch(() => {});
  const q = (body: string) => `${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  if (/@(gmail|googlemail)\.com$/i.test(to)) {
    const url = (b: string) => `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${q(b)}`;
    const long = url(text).length > 7500;
    window.open(url(long ? '' : text), '_blank', 'noopener');
    return long;
  }
  // Windows 는 긴 mailto 를 잘라 버린다. 길면 본문은 비우고 복사해 둔 것을 붙여넣게 한다
  const url = (b: string) => `mailto:${encodeURIComponent(to)}?subject=${q(b.replace(/\n/g, '\r\n'))}`;
  const long = url(text).length > 1900;
  window.location.href = url(long ? '' : text);
  return long;
}

function NoteCard({ note, active, focus, onActive, onChange, onAdd, onClose }: {
  note: Note; active: boolean; focus: boolean;
  onActive: () => void; onChange: (p: Partial<Note>) => void; onAdd: () => void; onClose: () => void;
}) {
  const { t } = useLang();
  const root = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState(false);
  const [asking, setAsking] = useState(false);
  const [mail, setMail] = useState(() => read(MAIL_KEY, ''));
  const [msg, setMsg] = useState('');
  const [empty, setEmpty] = useState(!note.html);
  const first = useRef(note.html);

  useEffect(() => {
    if (text.current) text.current.innerHTML = first.current;
    if (focus) text.current?.focus();
  }, [focus]);

  /** 제목줄은 이동, 오른쪽 아래 모서리는 크기 조절 */
  const drag = (e: RPointerEvent, kind: 'move' | 'size') => {
    if (e.button !== 0 || (kind === 'move' && (e.target as Element).closest('button'))) return;
    e.preventDefault();
    onActive();
    const el = e.currentTarget as HTMLElement, sx = e.clientX, sy = e.clientY, n = note;
    el.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => {
      const dx = m.clientX - sx, dy = m.clientY - sy;
      onChange(kind === 'move'
        ? { x: clamp(n.x + dx, 80 - n.w, innerWidth - 80), y: clamp(n.y + dy, 0, innerHeight - BAR) }
        : { w: Math.max(MIN_W, n.w + dx), h: Math.max(MIN_H, n.h + dy) });
    };
    const end = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  };

  const save = () => {
    setEmpty(!text.current?.textContent?.trim());
    setMsg('');
    onChange({ html: text.current?.innerHTML ?? '' });
  };
  const format = (cmd: string) => { text.current?.focus(); document.execCommand(cmd); save(); };

  const send = () => {
    const body = text.current?.innerText.trim() ?? '';
    if (!body) { setMsg(t('먼저 메모를 적어주세요.', 'Write something first.')); text.current?.focus(); return; }
    const to = mail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      if (asking) setMsg(t('메일 주소를 확인해 주세요.', 'Please check the address.'));
      setAsking(true);
      return;
    }
    write(MAIL_KEY, to);
    setAsking(false);
    setMsg(openMail(to, body)
      ? t('내용이 길어 복사해 두었어요. 메일 창에 붙여넣으세요.', 'Long note copied. Paste it into the email.')
      : t('메일 창이 열렸어요. 보내기만 누르면 됩니다.', 'Your email is ready. Just hit send.'));
  };

  const tools: [string, string, string][] = [
    ['bold', 'B', t('굵게', 'Bold')], ['italic', 'I', t('기울임', 'Italic')], ['underline', 'U', t('밑줄', 'Underline')],
    ['strikeThrough', 'ab', t('취소선', 'Strikethrough')], ['insertUnorderedList', '', t('글머리 기호', 'Bullets')],
  ];

  return (
    <div
      ref={root} role="dialog" aria-label={t('스티커 메모', 'Sticky note')} data-lenis-prevent
      className={`sn sn--${note.color} ${active ? 'is-active' : ''}`}
      style={{ left: note.x, top: note.y, width: note.w, height: note.h }}
      onPointerDown={onActive} onFocus={onActive}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); }
        if (e.key === 'Escape') { setMenu(false); setAsking(false); }
      }}
    >
      <div className="sn__bar" onPointerDown={(e) => drag(e, 'move')}>
        <button type="button" aria-label={t('새 메모', 'New note')} onClick={onAdd}><svg viewBox="0 0 16 16"><path d="M8 2.5v11M2.5 8h11" /></svg></button>
        <span />
        <button type="button" aria-label={t('메뉴', 'Menu')} aria-expanded={menu} onClick={() => setMenu(!menu)}><svg viewBox="0 0 16 16" className="is-fill"><circle cx="3" cy="8" r="1.1" /><circle cx="8" cy="8" r="1.1" /><circle cx="13" cy="8" r="1.1" /></svg></button>
        <button type="button" aria-label={t('메모 닫기', 'Close note')} onClick={onClose}><svg viewBox="0 0 16 16"><path d="M3 3l10 10M13 3L3 13" /></svg></button>
      </div>

      {menu && (
        <div className="sn__menu">
          <div className="sn__colors">
            {COLORS.map((c) => (
              <button key={c} type="button" className={`sn--${c}`} aria-label={t(COLORS_KR[c], c)} aria-pressed={c === note.color} onClick={() => { onChange({ color: c }); setMenu(false); }}>{c === note.color && '✓'}</button>
            ))}
          </div>
          <button type="button" className="sn__mi" onClick={() => { setMenu(false); setAsking(true); }}>{t('받는 메일 바꾸기', 'Change email address')}</button>
          <button type="button" className="sn__mi" onClick={onClose}>{t('메모 삭제', 'Delete note')}</button>
        </div>
      )}

      <div
        ref={text} className={`sn__text ${empty ? 'is-empty' : ''}`} contentEditable suppressContentEditableWarning spellCheck={false}
        role="textbox" aria-multiline="true" aria-label={t('메모 내용', 'Note text')} data-ph={t('메모를 작성하세요...', 'Take a note...')}
        onInput={save} onFocus={() => setMenu(false)} onDrop={(e) => e.preventDefault()}
        onPaste={(e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); }}
      />

      {msg && <p className="sn__msg" role="status">{msg}</p>}
      {asking && (
        <form className="sn__mail" noValidate onSubmit={(e) => { e.preventDefault(); send(); }}>
          <input autoFocus type="email" autoComplete="email" value={mail} onChange={(e) => setMail(e.target.value)} placeholder={t('받을 내 메일 주소', 'Your email address')} aria-label={t('받을 내 메일 주소', 'Your email address')} />
        </form>
      )}
      <div className="sn__tools">
        {tools.map(([cmd, label, name]) => (
          <button key={cmd} type="button" className={`sn__t sn__t--${cmd}`} aria-label={name} title={name} onMouseDown={(e) => e.preventDefault()} onClick={() => format(cmd)}>
            {label || <svg viewBox="0 0 16 16"><path d="M6 4h8M6 8h8M6 12h8M2.5 4h.01M2.5 8h.01M2.5 12h.01" /></svg>}
          </button>
        ))}
        <button type="button" className="sn__send" title="Ctrl + Enter" onClick={send}>{t('내 메일로', 'Email me')}</button>
      </div>
      <i className="sn__size" onPointerDown={(e) => drag(e, 'size')} aria-hidden="true" />
    </div>
  );
}

export default function StickyNotes() {
  const { pathname } = useLocation();
  const { t } = useLang();
  const [fine, setFine] = useState(() => matchMedia(FINE).matches);
  const [notes, setNotes] = useState<Note[]>(() => read<Note[]>(NOTES_KEY, []).map(inView));
  const [active, setActive] = useState('');
  const [fresh, setFresh] = useState('');
  const [seen, setSeen] = useState(false);
  const [hinted, setHinted] = useState(() => read(HINT_KEY, false));
  const endHint = useCallback(() => { write(HINT_KEY, true); setHinted(true); }, []);
  const [idle, setIdle] = useState(false);
  const endIdle = useCallback(() => setIdle(false), []);
  const cur = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const on = fine && !pathname.startsWith('/admin');

  useEffect(() => {
    const m = matchMedia(FINE), f = () => setFine(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  useEffect(() => { write(NOTES_KEY, notes); }, [notes]);
  useEffect(() => {
    const f = () => setNotes((s) => s.map(inView));
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);

  const add = useCallback((b: Box, color = 'yellow') => {
    const id = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    setNotes((s) => [...s, { id, ...place(b), color, html: '' }]);
    setFresh(id);
    endHint();
    setActive(id);
  }, [endHint]);

  useEffect(() => {
    if (!on) return;
    const html = document.documentElement, c = cur.current!, b = box.current!;
    html.classList.add('sq-cursor');
    let from: { x: number; y: number } | null = null, rect: Box | null = null, last: PointerEvent | null = null;

    // 움직이거나 스크롤하거나 자판을 치면 문구를 거두고 처음부터 다시 센다. 글을 쓰는 중에는 띄우지 않는다
    let timer = 0;
    const poke = () => {
      window.clearTimeout(timer);
      setIdle(false);
      timer = window.setTimeout(() => {
        const typing = document.activeElement?.closest('input, textarea, select, [contenteditable]');
        if (last && !from && !typing && c.classList.contains('is-on')) setIdle(true);
      }, IDLE_MS);
    };
    const show = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      // 화면이 바뀌기만 해도 브라우저가 같은 자리의 이동을 보내므로 실제로 움직였을 때만 센다
      if (!last || last.clientX !== e.clientX || last.clientY !== e.clientY) poke();
      c.classList.toggle('is-flip', e.clientX > innerWidth - 230);
      setSeen(true);
      last = e;
      paint(e.target instanceof Element ? e.target : null);
      c.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    };
    const paint = (el: Element | null) => {
      // 글자 입력칸과 끼워 넣은 영상 위에서는 원래 커서를 쓴다
      c.classList.toggle('is-on', !el?.closest('input, textarea, select, [contenteditable], iframe'));
      c.classList.toggle('is-link', !from && !!el?.closest('a[href], button, label, .lp__item'));
    };
    // 마우스는 가만히 있고 화면만 움직여도 지금 아래에 있는 것에 맞춘다
    const scrolled = () => { poke(); if (last && c.classList.contains('is-on')) paint(document.elementFromPoint(last.clientX, last.clientY)); };
    const hide = () => { c.classList.remove('is-on'); window.clearTimeout(timer); setIdle(false); };
    const down = (e: PointerEvent) => {
      poke();
      const el = e.target instanceof Element ? e.target : null;
      if (e.pointerType !== 'mouse' || e.button !== 0 || !el) return;
      if (!el.closest('.sn')) setActive('');
      if (el.closest(KEEP) || e.clientX >= html.clientWidth) return;
      from = { x: e.clientX, y: e.clientY };
      e.stopPropagation();
      (document.activeElement as HTMLElement | null)?.blur?.();
    };
    const move = (e: PointerEvent) => {
      show(e);
      if (!from) return;
      const x = clamp(e.clientX, 0, innerWidth), y = clamp(e.clientY, 0, innerHeight);
      rect = { x: Math.min(x, from.x), y: Math.min(y, from.y), w: Math.abs(x - from.x), h: Math.abs(y - from.y) };
      b.style.cssText = `display:block;left:${rect.x}px;top:${rect.y}px;width:${rect.w}px;height:${rect.h}px`;
    };
    const stop = () => { from = null; rect = null; b.style.cssText = ''; };
    const up = () => {
      const r = rect, was = from;
      stop();
      if (was && r && r.w > 24 && r.h > 24) add(r);
    };
    const key = (e: KeyboardEvent) => { poke(); if (e.key === 'Escape') stop(); };
    const noSelect = (e: Event) => { if (from) e.preventDefault(); };

    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('scroll', scrolled, { passive: true });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('blur', stop);
    window.addEventListener('keydown', key);
    document.addEventListener('selectstart', noSelect);
    document.addEventListener('dragstart', noSelect);
    html.addEventListener('pointerleave', hide);
    return () => {
      window.clearTimeout(timer);
      setIdle(false);
      html.classList.remove('sq-cursor');
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('scroll', scrolled);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', stop);
      window.removeEventListener('blur', stop);
      window.removeEventListener('keydown', key);
      document.removeEventListener('selectstart', noSelect);
      document.removeEventListener('dragstart', noSelect);
      html.removeEventListener('pointerleave', hide);
    };
  }, [on, add]);

  if (!on) return null;
  const intro = pathname === '/' && !hinted && notes.length === 0;
  return (
    <>
      {notes.map((n) => (
        <NoteCard
          key={n.id} note={n} active={n.id === active} focus={n.id === fresh}
          onActive={() => setActive(n.id)}
          onChange={(p) => setNotes((s) => s.map((x) => (x.id === n.id ? { ...x, ...p } : x)))}
          onAdd={() => add({ x: n.x + 32, y: n.y + 32, w: n.w, h: n.h }, n.color)}
          onClose={() => setNotes((s) => s.filter((x) => x.id !== n.id))}
        />
      ))}
      <div ref={box} className="sq-box" aria-hidden="true" />
      <div ref={cur} className="sq" aria-hidden="true"><i />{(intro || idle) && <Hint key={intro ? 'intro' : 'idle'} ask={t('지금 떠오른 영감이 있나요?', 'Got an idea right now?')} tell={t('그렇다면 네모를 그려주세요.', 'Then draw a square.')} start={intro ? seen : true} onSeen={intro ? endHint : endIdle} />}</div>
    </>
  );
}
