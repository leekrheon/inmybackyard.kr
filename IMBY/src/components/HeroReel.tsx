import { useCallback, useEffect, useRef, useState } from 'react';
import type { HeroMedia } from '../lib/data';

/**
 * 첫 화면 배너: 관리자에서 정한 순서대로 사진·영상을 전환하고, 끝까지 가면 처음으로 돌아간다.
 * 사진은 정한 시간(초)만큼, 영상은 관리자에서 정한 구간(없으면 끝까지)을 보여 준다. 다음 것은 미리 받아 두어 끊기지 않는다.
 */
const from = (m: HeroMedia) => Number(m.clip_start) || 0; // 관리자에서 정한 재생 구간의 시작(초)
const rewind = (v: HTMLVideoElement | null, m: HeroMedia) => { if (v && Math.abs(v.currentTime - from(m)) > 0.05) v.currentTime = from(m); };
const DIP_MS = 700; // 영상이 하나뿐일 때 끝과 처음 사이를 어둡게 이어 주는 시간

export default function HeroReel({ items, play, onLight }: { items: HeroMedia[]; play: boolean; onLight?: (light: boolean) => void }) {
  const root = useRef<HTMLDivElement | null>(null);
  const vids = useRef<Record<string, HTMLVideoElement | null>>({});
  const [i, setI] = useState(0);
  const [prev, setPrev] = useState(-1); // 막 끝난 장면. 다음 장면과 겹쳐 사라질 때까지 남겨 둔다
  const [bad, setBad] = useState<string[]>([]); // 열리지 않는 파일은 건너뛴다
  const [visible, setVisible] = useState(true);
  const [ready, setReady] = useState(false); // 첫 장면이 실제로 그려진 뒤에 연다 — 까만 화면이 끼지 않게
  const [dip, setDip] = useState(false);

  const n = items.length;
  let next = i;
  for (let k = 1; k < n; k++) {
    const c = (i + k) % n;
    if (!bad.includes(items[c].id)) { next = c; break; }
  }
  const cur = items[i];
  const broken = bad.includes(cur.id);

  const advance = useCallback(() => {
    if (next === i) { setDip(true); return; }
    vids.current[items[i].id]?.pause();
    rewind(vids.current[items[next].id], items[next]);
    setPrev(i);
    setI(next);
  }, [items, next, i]);

  // 하나뿐인 영상: 어두워진 사이에 처음으로 되감고 다시 밝아진다
  useEffect(() => {
    if (!dip) return;
    const id = window.setTimeout(() => {
      rewind(vids.current[cur.id], cur);
      setDip(false);
    }, DIP_MS);
    return () => window.clearTimeout(id);
  }, [dip, cur]);

  // 화면에서 벗어나면 멈추고, 돌아오면 이어서
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (broken) { if (next !== i) setI(next); return; }
    const v = vids.current[cur.id];
    if (!play || !visible || dip) { v?.pause(); return; }
    let timer = 0, raf = 0, alive = true;
    const after = (s: number) => { if (alive) setReady(true); if (alive && next !== i) timer = window.setTimeout(advance, s * 1000); };
    if (cur.kind === 'image') after(Number(cur.seconds) || 5);
    // 절전 모드처럼 자동 재생이 막히면 첫 장면을 사진처럼 보여 주고 넘어간다
    else {
      v?.play().catch(() => after(5));
      const end = Number(cur.clip_end) || 0;
      const watch = () => { if (v && v.currentTime >= end) advance(); else raf = requestAnimationFrame(watch); };
      if (end) raf = requestAnimationFrame(watch);
    }
    return () => { alive = false; window.clearTimeout(timer); cancelAnimationFrame(raf); };
  }, [cur, broken, play, visible, dip, advance, next, i]);

  // 워드마크가 놓이는 아래쪽이 밝은 장면이면 알린다 — 글자를 검게 바꿔 읽히게
  useEffect(() => {
    if (!onLight || !play || !visible || !ready) return;
    const c = document.createElement('canvas');
    c.width = 16; c.height = 6;
    const g = c.getContext('2d', { willReadFrequently: true });
    let light = false;
    const look = () => {
      const el = root.current?.querySelector<HTMLVideoElement | HTMLImageElement>('.is-on');
      if (!el || !g) return;
      const w = el instanceof HTMLVideoElement ? el.videoWidth : el.naturalWidth;
      const h = el instanceof HTMLVideoElement ? el.videoHeight : el.naturalHeight;
      if (!w || !h) return;
      try {
        g.drawImage(el, 0, h * 0.65, w, h * 0.35, 0, 0, 16, 6);
        const d = g.getImageData(0, 0, 16, 6).data;
        let sum = 0;
        for (let k = 0; k < d.length; k += 4) sum += 0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2];
        const avg = sum / 96;
        // 경계에서 깜빡이지 않게 켜고 끄는 기준을 벌려 둔다
        light = light ? avg > 140 : avg > 185;
      } catch { light = false; } // 다른 도메인 파일은 밝기를 읽을 수 없다
      onLight(light);
    };
    look();
    const id = window.setInterval(look, 250);
    return () => window.clearInterval(id);
  }, [onLight, play, visible, ready, i]);

  const fail = (id: string) => setBad((b) => (b.includes(id) ? b : [...b, id]));
  const live = items.filter((_, k) => k === i || k === next || k === prev);
  return (
    <div ref={root} className={`kv__reel ${play && ready && !broken ? 'is-on' : ''}`} aria-hidden="true">
      {live.map((m) => {
        const on = m.id === cur.id;
        return m.kind === 'video' ? (
          <video
            key={m.id}
            ref={(el) => { vids.current[m.id] = el; }}
            className={on && !dip ? 'is-on' : ''}
            src={m.url}
            muted
            playsInline
            preload={on || play ? 'auto' : 'none'}
            onLoadedMetadata={(e) => rewind(e.currentTarget, m)}
            onPlaying={() => setReady(true)}
            onEnded={() => { if (on) advance(); }}
            onError={() => fail(m.id)}
          />
        ) : (
          <img key={m.id} className={on ? 'is-on' : ''} src={m.url} alt="" onError={() => fail(m.id)} />
        );
      })}
    </div>
  );
}
