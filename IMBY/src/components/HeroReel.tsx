import { useCallback, useEffect, useRef, useState } from 'react';
import type { HeroMedia } from '../lib/data';

/**
 * 첫 화면 배너: 관리자에서 정한 순서대로 사진·영상을 전환하고, 끝까지 가면 처음으로 돌아간다.
 * 사진은 정한 시간(초)만큼, 영상은 끝날 때까지 보여 준다. 다음 것은 미리 받아 두어 끊기지 않는다.
 */
export default function HeroReel({ items, play }: { items: HeroMedia[]; play: boolean }) {
  const root = useRef<HTMLDivElement | null>(null);
  const vids = useRef<Record<string, HTMLVideoElement | null>>({});
  const [i, setI] = useState(0);
  const [bad, setBad] = useState<string[]>([]); // 열리지 않는 파일은 건너뛴다
  const [visible, setVisible] = useState(true);

  const n = items.length;
  let next = i;
  for (let k = 1; k < n; k++) {
    const c = (i + k) % n;
    if (!bad.includes(items[c].id)) { next = c; break; }
  }
  const cur = items[i];
  const broken = bad.includes(cur.id);

  const advance = useCallback(() => {
    const v = vids.current[items[next].id];
    if (v) v.currentTime = 0;
    if (next === i) v?.play().catch(() => {});
    else setI(next);
  }, [items, next, i]);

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
    if (!play || !visible) { v?.pause(); return; }
    let timer = 0, alive = true;
    const after = (s: number) => { if (alive && next !== i) timer = window.setTimeout(advance, s * 1000); };
    if (cur.kind === 'image') after(Number(cur.seconds) || 5);
    // 절전 모드처럼 자동 재생이 막히면 첫 장면을 사진처럼 보여 주고 넘어간다
    else v?.play().catch(() => after(5));
    return () => { alive = false; window.clearTimeout(timer); };
  }, [cur, broken, play, visible, advance, next, i]);

  const fail = (id: string) => setBad((b) => (b.includes(id) ? b : [...b, id]));
  const live = items.filter((_, k) => k === i || k === next);
  return (
    <div ref={root} className={`kv__reel ${play && !broken ? 'is-on' : ''}`} aria-hidden="true">
      {live.map((m) => {
        const on = m.id === cur.id;
        return m.kind === 'video' ? (
          <video
            key={m.id}
            ref={(el) => { vids.current[m.id] = el; }}
            className={on ? 'is-on' : ''}
            src={m.url}
            muted
            playsInline
            preload={on || play ? 'auto' : 'none'}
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
