import { Fragment, useCallback, useEffect, useState } from 'react';
import { supabase, uploadLarge } from '../lib/supabase';
import type { HeroMedia } from '../lib/data';
import AdminTrim, { clock } from './AdminTrim';

/** 이 브라우저에서 열리는 파일인지 올리기 전에 확인 (아이폰 HEVC .mov, HEIC 등은 방문자 화면에서 안 나올 수 있다) */
function canOpen(file: File) {
  return new Promise<boolean>((resolve) => {
    const url = URL.createObjectURL(file);
    const done = (ok: boolean) => { URL.revokeObjectURL(url); resolve(ok); };
    if (file.type.startsWith('video/')) {
      const v = document.createElement('video');
      v.preload = 'metadata'; v.muted = true;
      v.onloadedmetadata = () => done(v.videoWidth > 0);
      v.onerror = () => done(false);
      v.src = url;
    } else {
      const im = new Image();
      im.onload = () => done(true);
      im.onerror = () => done(false);
      im.src = url;
    }
  });
}

/** 메인 배너 — 첫 화면에서 IMBY 가 사라진 뒤 1, 2, 3… 순서대로 전환되는 사진·영상 */
export default function AdminBanner({ upload }: { upload: (f: File) => Promise<string> }) {
  const [rows, setRows] = useState<HeroMedia[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [trim, setTrim] = useState<string | null>(null); // 구간을 자르고 있는 영상

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('hero_media').select('*').order('sort_order').order('created_at');
    if (error) return setMsg(error.message);
    setRows((data as HeroMedia[]) ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const add = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    const fails: string[] = [];
    let order = rows.reduce((m, r) => Math.max(m, r.sort_order), 0);
    for (const [k, file] of files.entries()) {
      setMsg(`올리는 중… ${k + 1}/${files.length} ${file.name}`);
      const kind = file.type.startsWith('video/') ? 'video' : file.type.startsWith('image/') ? 'image' : null;
      if (!kind) { fails.push(`${file.name}: 사진이나 영상 파일이 아니에요`); continue; }
      if (!(await canOpen(file))) { fails.push(`${file.name}: 웹에서 재생할 수 없는 형식이에요 (영상은 MP4 H.264, 사진은 JPG·PNG·WebP)`); continue; }
      try {
        const url = file.size > 6 * 1024 * 1024
          ? await uploadLarge(file, (p) => setMsg(`올리는 중… ${k + 1}/${files.length} ${file.name} ${Math.round(p * 100)}%`))
          : await upload(file);
        const { error } = await supabase.from('hero_media').insert({ kind, url, name: file.name, sort_order: ++order });
        if (error) throw error;
      } catch (er) { fails.push(`${file.name}: ${(er as Error).message}`); }
    }
    setBusy(false);
    setMsg(fails.length ? `올리지 못한 파일 — ${fails.join(' / ')}` : '올렸어요. 메인에 바로 반영돼요.');
    load();
  };

  const move = async (from: number, to: number) => {
    if (busy || from === to || to < 0 || to >= rows.length) return;
    const next = [...rows];
    next.splice(to, 0, ...next.splice(from, 1));
    setRows(next.map((r, k) => ({ ...r, sort_order: k + 1 })));
    setBusy(true);
    const res = await Promise.all(next.map((r, k) => (r.sort_order === k + 1 ? null : supabase.from('hero_media').update({ sort_order: k + 1 }).eq('id', r.id))));
    setBusy(false);
    const bad = res.find((x) => x?.error);
    setMsg(bad?.error ? `순서를 저장하지 못했어요: ${bad.error.message}` : '순서를 저장했어요.');
    if (bad) load();
  };

  const update = async (id: string, patch: Partial<HeroMedia>) => {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    const { error } = await supabase.from('hero_media').update(patch).eq('id', id);
    setMsg(error ? error.message : '저장했어요.');
    if (error) load();
    return !error;
  };

  const remove = async (r: HeroMedia) => {
    if (!confirm('이 배너를 삭제할까요? 되돌릴 수 없어요.')) return;
    const { error } = await supabase.from('hero_media').delete().eq('id', r.id);
    setMsg(error ? error.message : '삭제했어요.');
    load();
  };

  return (
    <div>
      <div className="adm-bar">
        <span>{rows.length}개</span>
        {msg && <span className="adm-msg" role="status">{msg}</span>}
        <label className={`adm-btn ${busy ? 'is-busy' : ''}`}>
          {busy ? '처리 중…' : '+ 사진 · 영상 추가'}
          <input type="file" accept="image/*,video/*" multiple hidden disabled={busy} onChange={(e) => { add(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
        </label>
      </div>
      <p className="adm-note">메인 첫 화면에서 IMBY 가 사라진 뒤 위에서부터 차례로 나오고, 끝나면 처음으로 돌아가요. 끌어서 옮기거나 화살표로 순서를 바꾸세요. 영상은 소리 없이 재생되고, ‘구간 자르기’에서 어디부터 어디까지 틀지 정할 수 있어요. 화질을 낮추지 않고 원본 그대로 올라가니, 4K 영상은 MP4(H.264)로 넣어 주세요.</p>
      {rows.length === 0 && <p className="adm-empty">아직 배너가 없어요. 비어 있으면 별 배경만 보여요.</p>}
      <ol className="adm-ban">
        {rows.map((r, k) => (
          <Fragment key={r.id}>
          <li
            className={`adm-ban__row ${r.published ? '' : 'is-off'} ${over === k && drag !== null && drag !== k ? 'is-over' : ''}`}
            onDragOver={(e) => { if (drag !== null) { e.preventDefault(); setOver(k); } }}
            onDrop={(e) => { e.preventDefault(); if (drag !== null) move(drag, k); setDrag(null); setOver(null); }}
          >
            <span className="adm-ban__grip" title="끌어서 순서 바꾸기" draggable={!busy} onDragStart={(e) => { setDrag(k); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', r.id); }} onDragEnd={() => { setDrag(null); setOver(null); }}>⠿</span>
            <strong className="adm-ban__no">{r.published ? rows.slice(0, k + 1).filter((x) => x.published).length : '–'}</strong>
            {r.kind === 'video' ? <video src={r.url} muted playsInline preload="metadata" /> : <img src={r.url} alt="" draggable={false} />}
            <div className="adm-ban__info">
              <span className="adm-ban__name">{r.name ?? r.url}</span>
              {r.kind === 'video' ? <span className="adm-ban__meta">영상 · {Number(r.clip_start) || r.clip_end ? `${clock(Number(r.clip_start) || 0)} ~ ${r.clip_end ? clock(Number(r.clip_end)) : '끝'}` : '처음부터 끝까지'}</span> : (
                <label className="adm-ban__meta">사진 ·
                  <input type="number" min={1} max={60} key={r.seconds} defaultValue={r.seconds} onBlur={(e) => {
                    const v = Math.min(60, Math.max(1, Number(e.target.value) || 5));
                    e.target.value = String(v);
                    if (v !== Number(r.seconds)) update(r.id, { seconds: v });
                  }} />초 동안
                </label>
              )}
            </div>
            <label className="adm-switch"><input type="checkbox" checked={r.published} onChange={(e) => update(r.id, { published: e.target.checked })} /><span>{r.published ? '공개' : '숨김'}</span></label>
            <span className="adm-actions">
              {r.kind === 'video' && <button className="adm-btn adm-btn--ghost" aria-expanded={trim === r.id} onClick={() => setTrim(trim === r.id ? null : r.id)}>구간 자르기</button>}
              <button className="adm-btn adm-btn--ghost" aria-label="위로" disabled={busy || k === 0} onClick={() => move(k, k - 1)}>↑</button>
              <button className="adm-btn adm-btn--ghost" aria-label="아래로" disabled={busy || k === rows.length - 1} onClick={() => move(k, k + 1)}>↓</button>
              <button className="adm-btn adm-btn--danger" onClick={() => remove(r)}>삭제</button>
            </span>
          </li>
          {trim === r.id && (
            <li>
              <AdminTrim url={r.url} start={Number(r.clip_start) || 0} end={r.clip_end ? Number(r.clip_end) : null} onSave={(s, e) => update(r.id, { clip_start: s, clip_end: e })} onClose={() => setTrim(null)} />
            </li>
          )}
          </Fragment>
        ))}
      </ol>
    </div>
  );
}
