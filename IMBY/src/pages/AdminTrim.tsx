import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

const FRAMES = 10;  // 구간 막대에 까는 장면 수
const MIN_LEN = 1;  // 너무 짧아 깜빡이지 않도록 최소 1초
const round = (s: number) => Math.round(s * 10) / 10;
export const clock = (s: number) => `${Math.floor(round(s) / 60)}:${(round(s) % 60).toFixed(1).padStart(4, '0')}`;

type Props = {
  url: string;
  start: number;
  end: number | null;
  onSave: (start: number, end: number | null) => Promise<boolean>;
  onClose: () => void;
};

/** 영상에서 메인에 틀 구간을 고른다. 원본은 자르지 않고 시작·끝 시간만 저장한다. */
export default function AdminTrim({ url, start, end, onSave, onClose }: Props) {
  const video = useRef<HTMLVideoElement | null>(null);
  const track = useRef<HTMLDivElement | null>(null);
  const strip = useRef<HTMLDivElement | null>(null);
  const [dur, setDur] = useState(0);
  const [a, setA] = useState(start);
  const [b, setB] = useState(end ?? 0);
  const [now, setNow] = useState(start);
  const [playing, setPlaying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const grab = useRef<'a' | 'b' | 'now' | null>(null);

  const ready = (d: number) => {
    if (!Number.isFinite(d) || d <= 0) return;
    // 0.1초 단위로 내려서 끝 손잡이가 영상 길이를 넘지 않게
    const max = Math.floor(d * 10) / 10;
    const e = end === null ? max : Math.min(end, max);
    setDur(max); setB(e); setA(Math.max(0, Math.min(start, e - MIN_LEN)));
    if (video.current) video.current.currentTime = start;
  };

  // 막대에 장면을 깐다: 숨은 영상 하나로 차례차례 옮겨 가며 그린다
  useEffect(() => {
    if (!dur) return;
    const v = document.createElement('video');
    v.muted = true; v.preload = 'auto'; v.playsInline = true; v.src = url;
    let k = 0;
    const seek = () => { v.currentTime = Math.min(dur - 0.05, ((k + 0.5) / FRAMES) * dur); };
    const draw = () => {
      const c = strip.current?.children[k] as HTMLCanvasElement | undefined;
      if (!c) return;
      const g = c.getContext('2d');
      const s = Math.max(c.width / v.videoWidth, c.height / v.videoHeight);
      g?.drawImage(v, (c.width - v.videoWidth * s) / 2, (c.height - v.videoHeight * s) / 2, v.videoWidth * s, v.videoHeight * s);
      if (++k < FRAMES) seek();
    };
    v.addEventListener('loadeddata', seek, { once: true });
    v.addEventListener('seeked', draw);
    return () => { v.removeEventListener('seeked', draw); v.removeAttribute('src'); v.load(); };
  }, [url, dur]);

  // 재생 중에는 고른 구간 안에서만 되풀이한다
  useEffect(() => {
    if (!playing) return;
    let id = 0;
    const tick = () => {
      const v = video.current;
      if (v) {
        if (v.currentTime >= b || v.ended) { v.currentTime = a; v.play().catch(() => setPlaying(false)); }
        setNow(v.currentTime);
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, a, b]);

  const stop = () => { video.current?.pause(); setPlaying(false); };
  const show = (s: number) => { setNow(s); if (video.current) video.current.currentTime = s; };
  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (playing) return stop();
    if (v.currentTime < a || v.currentTime >= b - 0.1) v.currentTime = a;
    v.play().then(() => setPlaying(true)).catch(() => setErr('이 브라우저에서 재생하지 못했어요.'));
  };
  const putA = (s: number) => { const x = round(Math.max(0, Math.min(s, b - MIN_LEN))); setA(x); show(x); };
  const putB = (s: number) => { const x = round(Math.min(dur, Math.max(s, a + MIN_LEN))); setB(x); show(x); };

  const at = (e: PointerEvent) => {
    const r = track.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * dur;
  };
  const down = (e: PointerEvent) => {
    if (!dur) return;
    const h = (e.target as HTMLElement).closest<HTMLElement>('[data-h]')?.dataset.h as 'a' | 'b' | undefined;
    grab.current = h ?? 'now';
    track.current!.setPointerCapture(e.pointerId);
    stop();
    if (!h) show(at(e));
  };
  const drag = (e: PointerEvent) => {
    if (grab.current === 'a') putA(at(e));
    else if (grab.current === 'b') putB(at(e));
    else if (grab.current === 'now') show(at(e));
  };
  const keys = (put: (s: number) => void, v: number) => (e: KeyboardEvent) => {
    const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!d) return;
    e.preventDefault(); stop();
    put(v + d * (e.shiftKey ? 1 : 0.1));
  };

  const save = async () => {
    setSaving(true); setErr('');
    const ok = await onSave(a, b >= dur ? null : b);
    setSaving(false);
    if (ok) onClose(); else setErr('저장하지 못했어요. 다시 시도해 주세요.');
  };
  const pct = (s: number) => `${dur ? (s / dur) * 100 : 0}%`;

  return (
    <div className="adm-trim">
      <video ref={video} className="adm-trim__view" src={url} muted playsInline preload="auto" onLoadedMetadata={(e) => ready(e.currentTarget.duration)} onError={() => setErr('영상을 불러오지 못했어요.')} onClick={toggle} />
      <div className="adm-trim__side">
        <div className="adm-trim__track" ref={track} onPointerDown={down} onPointerMove={drag} onPointerUp={() => { grab.current = null; }} onPointerCancel={() => { grab.current = null; }}>
          <div className="adm-trim__strip" ref={strip} aria-hidden="true">{Array.from({ length: FRAMES }, (_, k) => <canvas key={k} width={160} height={90} />)}</div>
          <i className="adm-trim__cut" style={{ left: 0, width: pct(a) }} />
          <i className="adm-trim__cut" style={{ left: pct(b), right: 0 }} />
          <i className="adm-trim__keep" style={{ left: pct(a), width: pct(b - a) }} />
          <i className="adm-trim__now" style={{ left: pct(now) }} />
          <button type="button" data-h="a" className="adm-trim__h" style={{ left: pct(a) }} role="slider" aria-label="시작" aria-valuemin={0} aria-valuemax={dur} aria-valuenow={a} aria-valuetext={clock(a)} onKeyDown={keys(putA, a)} />
          <button type="button" data-h="b" className="adm-trim__h adm-trim__h--b" style={{ left: pct(b) }} role="slider" aria-label="끝" aria-valuemin={0} aria-valuemax={dur} aria-valuenow={b} aria-valuetext={clock(b)} onKeyDown={keys(putB, b)} />
        </div>
        <div className="adm-trim__nums">
          <Sec label="시작" value={a} onSet={putA} />
          <Sec label="끝" value={b} onSet={putB} />
          <span className="adm-trim__len">{dur ? `${round(b - a).toFixed(1)}초 재생 · 전체 ${dur.toFixed(1)}초` : '불러오는 중…'}</span>
        </div>
        <div className="adm-trim__btns">
          <button type="button" className="adm-btn adm-btn--ghost" disabled={!dur} onClick={toggle}>{playing ? '멈춤' : '구간 재생'}</button>
          <button type="button" className="adm-btn adm-btn--ghost" disabled={!dur} onClick={() => { stop(); putA(now); }}>지금 장면부터</button>
          <button type="button" className="adm-btn adm-btn--ghost" disabled={!dur} onClick={() => { stop(); putB(now); }}>지금 장면까지</button>
          <button type="button" className="adm-btn adm-btn--ghost" disabled={!dur} onClick={() => { stop(); setA(0); setB(dur); show(0); }}>전체로</button>
        </div>
        <div className="adm-trim__foot">
          {err && <span className="adm-msg" role="alert">{err}</span>}
          <button type="button" className="adm-btn adm-btn--ghost" onClick={onClose}>취소</button>
          <button type="button" className="adm-btn" disabled={!dur || saving} onClick={save}>{saving ? '저장 중…' : '이 구간으로 저장'}</button>
        </div>
      </div>
    </div>
  );
}

function Sec({ label, value, onSet }: { label: string; value: number; onSet: (s: number) => void }) {
  return (
    <label>{label}
      <input type="number" min={0} step={0.1} key={value} defaultValue={value.toFixed(1)} onBlur={(e) => {
        const v = Number(e.target.value);
        if (e.target.value !== '' && Number.isFinite(v) && round(v) !== round(value)) onSet(v);
        else e.target.value = value.toFixed(1);
      }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />초
    </label>
  );
}
