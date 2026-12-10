/* IMFY ad mock-up editor: fine-tune a generated ad without spending an image generation.
   - tone: brightness / contrast / saturation / warmth
   - text layers: edit the copy, add text, drag to move, size / weight / colour / align / backing box
   - AI revision: describe a change and regenerate from the same idea (uses one image credit)
   window.openAdEditor(d, {onSave(dataUrl, state), onRevise(instruction)})  */
(function () {
  const css = `
.aded{position:fixed;inset:0;z-index:300;background:rgba(10,10,12,.72);display:flex;align-items:center;justify-content:center;padding:18px;font:13px/1.45 'Pretendard Variable',Pretendard,system-ui,sans-serif;color:#111}
.aded-box{background:#fff;border-radius:16px;width:min(1180px,100%);max-height:100%;display:grid;grid-template-columns:1fr 320px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.35)}
.aded-stage{background:#ececee;display:flex;align-items:center;justify-content:center;padding:18px;min-height:0;overflow:auto;position:relative}
.aded-stage canvas{max-width:100%;max-height:calc(100vh - 80px);box-shadow:0 2px 14px rgba(0,0,0,.18);cursor:default;touch-action:none}
.aded-side{padding:16px 16px 14px;overflow:auto;max-height:calc(100vh - 36px);display:flex;flex-direction:column;gap:14px;border-left:1px solid #e6e6e8}
.aded h4{margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:-.1px;color:#555;text-transform:uppercase}
.aded .row{display:grid;grid-template-columns:62px 1fr 34px;align-items:center;gap:8px;margin:4px 0}
.aded .row span:last-child{text-align:right;color:#888;font-variant-numeric:tabular-nums}
.aded input[type=range]{width:100%;accent-color:#111}
.aded textarea,.aded select,.aded input[type=text]{width:100%;box-sizing:border-box;border:1px solid #d9d9dc;border-radius:8px;padding:7px 9px;font:inherit;background:#fff;color:#111}
.aded textarea{resize:vertical;min-height:54px}
.aded .btns{display:flex;gap:6px;flex-wrap:wrap}
.aded button{border:1px solid #d9d9dc;background:#fff;border-radius:8px;padding:7px 11px;font:inherit;font-weight:600;cursor:pointer;color:#111}
.aded button:hover{background:#f4f4f5}
.aded button.pri{background:#111;color:#fff;border-color:#111}
.aded button.pri:hover{background:#333}
.aded button.on{background:#111;color:#fff;border-color:#111}
.aded .layers{display:flex;flex-direction:column;gap:4px}
.aded .layers button{text-align:left;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aded .hint{color:#888;font-size:11.5px;margin:4px 0 0}
.aded .foot{margin-top:auto;display:flex;gap:6px;justify-content:flex-end;padding-top:8px;border-top:1px solid #eee}
.aded .tl{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px}
.aded input[type=color]{width:100%;height:32px;border:1px solid #d9d9dc;border-radius:8px;padding:2px;background:#fff}
@media (max-width:820px){.aded-box{grid-template-columns:1fr;overflow:auto}.aded-side{max-height:none;border-left:0;border-top:1px solid #e6e6e8}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const FONT = "'Pretendard Variable',Pretendard,'Apple SD Gothic Neo','Malgun Gothic',sans-serif";

  window.openAdEditor = async function (d, opts = {}) {
    const img = new Image(); img.crossOrigin = 'anonymous';
    // load through a blob URL so the canvas is never tainted by a cross-origin image (export stays possible)
    if (!d._original) {
      try { d._original = /^(data|blob):/.test(d.image) ? d.image : URL.createObjectURL(await (await fetch(d.image)).blob()); }
      catch (e) { d._original = d.image; }
    }
    const src = d._original;
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = src; }).catch(() => null);
    if (!img.naturalWidth) { alert('이미지를 불러오지 못했어요'); return; }
    const W = img.naturalWidth, H = img.naturalHeight;
    // state persists on d so re-opening continues where you left off
    const S = d._edit ? JSON.parse(JSON.stringify(d._edit)) : {
      tone: { b: 100, c: 100, s: 100, w: 0 },
      layers: []
    };
    let sel = S.layers.length ? 0 : -1;
    const hist = []; const snap = () => { hist.push(JSON.stringify(S)); if (hist.length > 60) hist.shift(); };

    const root = document.createElement('div'); root.className = 'aded';
    root.innerHTML = `<div class="aded-box" role="dialog" aria-label="시안 세부 수정">
      <div class="aded-stage"><canvas></canvas></div>
      <div class="aded-side">
        <div><h4>톤</h4>
          ${[['b', '밝기', 50, 150], ['c', '대비', 50, 150], ['s', '채도', 0, 200], ['w', '색온도', -50, 50]].map(([k, l, a, z]) =>
            `<label class="row"><span>${l}</span><input type="range" data-t="${k}" min="${a}" max="${z}"><span data-v="${k}"></span></label>`).join('')}
        </div>
        <div><h4>텍스트</h4>
          <div class="layers" data-layers></div>
          <div class="btns" style="margin-top:6px"><button data-act="add">+ 텍스트 추가</button><button data-act="addcopy" title="생성된 카피를 레이어로">+ 카피 넣기</button><button data-act="del">삭제</button></div>
          <div data-props style="margin-top:8px">
            <textarea data-p="text" placeholder="문구"></textarea>
            <label class="row"><span>크기</span><input type="range" data-p="size" min="1" max="20" step=".1"><span data-pv="size"></span></label>
            <div class="tl">
              <select data-p="weight"><option value="400">보통</option><option value="600">세미볼드</option><option value="800">볼드</option><option value="900">블랙</option></select>
              <select data-p="align"><option value="left">왼쪽 정렬</option><option value="center">가운데 정렬</option><option value="right">오른쪽 정렬</option></select>
              <input type="color" data-p="color" title="글자색">
              <select data-p="box"><option value="none">배경 없음</option><option value="dark">어두운 띠</option><option value="light">밝은 띠</option><option value="shadow">그림자</option></select>
            </div>
            <p class="hint">캔버스에서 텍스트를 드래그해 위치를 옮겨요. 왼쪽 아래 IMBY 로고 영역은 Lab 로고 AOI라 비워 두는 게 좋아요.</p>
          </div>
        </div>
        <div><h4>AI로 다시 그리기</h4>
          <textarea data-rev placeholder="예: 배경을 밤 장면으로, 인물 표정을 더 밝게"></textarea>
          <div class="btns" style="margin-top:6px"><button data-act="revise">수정 요청으로 재생성</button></div>
          <p class="hint">같은 아이디어에 요청을 더해 새 시안을 만들어요. 이미지 횟수가 1회 차감돼요.</p>
        </div>
        <div class="foot"><button data-act="undo">되돌리기</button><button data-act="reset">원본으로</button><button data-act="close">취소</button><button class="pri" data-act="save">적용</button></div>
      </div></div>`;
    document.body.appendChild(root);
    const $ = q => root.querySelector(q), $$ = q => [...root.querySelectorAll(q)];
    const cv = $('canvas'), ctx = cv.getContext('2d'); cv.width = W; cv.height = H;

    const toneFilter = t => `brightness(${t.b}%) contrast(${t.c}%) saturate(${t.s}%)`;
    function layerBox(L) {
      const fs = L.size / 100 * W, lines = L.text.split('\n');
      ctx.font = `${L.weight} ${fs}px ${FONT}`;
      const w = Math.max(1, ...lines.map(s => ctx.measureText(s).width)), lh = fs * 1.25, h = lh * lines.length;
      const x = L.x * W, y = L.y * H, x0 = L.align === 'center' ? x - w / 2 : L.align === 'right' ? x - w : x;
      return { fs, lines, w, h, lh, x, y, x0 };
    }
    function draw(final) {
      ctx.save(); ctx.filter = toneFilter(S.tone); ctx.drawImage(img, 0, 0, W, H); ctx.restore();
      if (S.tone.w) { ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = Math.abs(S.tone.w) / 100;
        ctx.fillStyle = S.tone.w > 0 ? '#ff9a3c' : '#3c8dff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
      S.layers.forEach((L, i) => {
        if (!L.text.trim()) return;
        const B = layerBox(L), pad = B.fs * .35;
        ctx.save(); ctx.font = `${L.weight} ${B.fs}px ${FONT}`; ctx.textBaseline = 'top'; ctx.textAlign = L.align;
        if (L.box === 'dark' || L.box === 'light') { ctx.fillStyle = L.box === 'dark' ? 'rgba(0,0,0,.55)' : 'rgba(255,255,255,.78)';
          ctx.fillRect(B.x0 - pad, B.y - pad, B.w + pad * 2, B.h + pad * 2); }
        if (L.box === 'shadow') { ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = B.fs * .35; ctx.shadowOffsetY = B.fs * .06; }
        ctx.fillStyle = L.color; B.lines.forEach((s, k) => ctx.fillText(s, B.x, B.y + k * B.lh));
        ctx.restore();
        if (!final && i === sel) { ctx.save(); ctx.strokeStyle = '#2f7bff'; ctx.lineWidth = Math.max(2, W / 500); ctx.setLineDash([W / 120, W / 160]);
          ctx.strokeRect(B.x0 - pad, B.y - pad, B.w + pad * 2, B.h + pad * 2); ctx.restore(); }
      });
      if (!final) { // logo AOI guide (IMFY places the IMBY logo bottom-left: 3% margin, 24% width, 2000x333)
        const lw = W * .24, lh = lw * 333 / 2000; ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = Math.max(1, W / 900);
        ctx.setLineDash([W / 200, W / 200]); ctx.strokeRect(W * .03, H - W * .03 - lh, lw, lh); ctx.restore(); }
    }
    function syncUI() {
      $$('[data-t]').forEach(r => { r.value = S.tone[r.dataset.t]; $(`[data-v="${r.dataset.t}"]`).textContent = S.tone[r.dataset.t]; });
      $('[data-layers]').innerHTML = S.layers.length ? S.layers.map((L, i) => `<button data-i="${i}" class="${i === sel ? 'on' : ''}">${esc(L.text.split('\n')[0] || '(빈 텍스트)')}</button>`).join('') : '<p class="hint" style="margin:0">텍스트 레이어가 없어요.</p>';
      $$('[data-layers] button').forEach(b => b.onclick = () => { sel = +b.dataset.i; syncUI(); draw(); });
      const L = S.layers[sel]; $('[data-props]').style.display = L ? '' : 'none';
      if (L) { $$('[data-p]').forEach(el => { el.value = L[el.dataset.p]; }); $('[data-pv="size"]').textContent = (+L.size).toFixed(1); }
    }
    const newLayer = text => ({ text, x: .5, y: .1, size: 5, weight: '800', align: 'center', color: '#ffffff', box: 'shadow' });

    $$('[data-t]').forEach(r => { r.onpointerdown = snap; r.oninput = () => { S.tone[r.dataset.t] = +r.value; syncUI(); draw(); }; });
    $$('[data-p]').forEach(el => {
      el.onfocus = snap;
      el.oninput = () => { const L = S.layers[sel]; if (!L) return; L[el.dataset.p] = el.dataset.p === 'size' ? +el.value : el.value;
        if (el.dataset.p === 'size') $('[data-pv="size"]').textContent = (+el.value).toFixed(1);
        if (el.dataset.p === 'text') { const b = $(`[data-layers] button[data-i="${sel}"]`); if (b) b.textContent = el.value.split('\n')[0] || '(빈 텍스트)'; }
        draw(); };
    });

    // drag text on canvas
    const pt = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; };
    let drag = null;
    cv.onpointerdown = e => {
      const p = pt(e);
      for (let i = S.layers.length - 1; i >= 0; i--) { const B = layerBox(S.layers[i]), pad = B.fs * .35;
        if (p.x >= B.x0 - pad && p.x <= B.x0 + B.w + pad && p.y >= B.y - pad && p.y <= B.y + B.h + pad) {
          snap(); sel = i; drag = { i, dx: p.x - B.x, dy: p.y - B.y }; cv.setPointerCapture(e.pointerId); syncUI(); draw(); return; } }
    };
    cv.onpointermove = e => {
      const p = pt(e);
      if (!drag) { cv.style.cursor = S.layers.some(L => { const B = layerBox(L), pad = B.fs * .35; return p.x >= B.x0 - pad && p.x <= B.x0 + B.w + pad && p.y >= B.y - pad && p.y <= B.y + B.h + pad; }) ? 'move' : 'default'; return; }
      const L = S.layers[drag.i]; L.x = Math.min(1, Math.max(0, (p.x - drag.dx) / W)); L.y = Math.min(1, Math.max(0, (p.y - drag.dy) / H)); draw();
    };
    cv.onpointerup = () => { drag = null; };

    const close = () => { root.remove(); removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !/TEXTAREA|INPUT/.test(document.activeElement.tagName)) { e.preventDefault(); act.undo(); } };
    addEventListener('keydown', onKey);
    root.onclick = e => { if (e.target === root) close(); };

    const act = {
      add() { snap(); S.layers.push(newLayer('새 문구')); sel = S.layers.length - 1; syncUI(); draw(); $('[data-p="text"]').focus(); $('[data-p="text"]').select(); },
      addcopy() { if (!d.copy) return alert('이 시안에는 생성된 카피가 없어요'); snap(); S.layers.push({ ...newLayer(d.copy), y: .78, size: 4.2, box: 'dark' }); sel = S.layers.length - 1; syncUI(); draw(); },
      del() { if (sel < 0) return; snap(); S.layers.splice(sel, 1); sel = Math.min(sel, S.layers.length - 1); syncUI(); draw(); },
      undo() { const h = hist.pop(); if (!h) return; const o = JSON.parse(h); S.tone = o.tone; S.layers = o.layers; sel = Math.min(sel, S.layers.length - 1); syncUI(); draw(); },
      reset() { snap(); S.tone = { b: 100, c: 100, s: 100, w: 0 }; S.layers = []; sel = -1; syncUI(); draw(); },
      close,
      save() { draw(true); const url = cv.toDataURL('image/png'); close(); opts.onSave && opts.onSave(url, S); },
      revise() { const t = $('[data-rev]').value.trim(); if (!t) { $('[data-rev]').focus(); return; } close(); opts.onRevise && opts.onRevise(t); }
    };
    $$('[data-act]').forEach(b => b.onclick = () => act[b.dataset.act]());
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    syncUI(); draw();
  };
})();
