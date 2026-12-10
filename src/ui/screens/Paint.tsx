/**
 * v0.8.0 boyama ekranı. Motor (PaintSession, Board, Renderer, giriş denetimi) değişmedi; yalnız görsel
 * katman yenilendi: ince üst çubuk (geri, ad, ilerleme, favori, ⋯), olabildiğince büyük tuval, altta
 * büyük dokunma hedefli palet ve sık araçlar; seyrek seçenekler ⋯ alt panelinde. İsteğe bağlı odak modu.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ensureTemplate, loadedTemplate, templateById } from '../../content/registry';
import type { Template } from '../../core/types';
import { PaintSession, type SessionState } from '../../engine/PaintSession';
import { deleteProgress, getProgress, requestPersistence } from '../../storage/db';
import { Icon } from '../components/Icon';
import { SymbolGlyph } from '../components/SymbolGlyph';
import { cardTitle, cleanTitle, isSealed } from '../components/Thumb';
import { Celebration } from '../components/Celebration';
import { back, go } from '../router';
import { useApp } from '../store';
import { formatDuration, shareOrDownload, slug } from '../util';
import { sectionsAvailable } from '../../imaging/profiles';
import { itemUnlocked, letterReady } from '../../core/personal';
import { dayKey } from '../../core/journey';
import { Bar, Dialog, Empty, Loading, Sheet } from '../kit';

export function Paint({ id }: { id: string }) {
  const meta = templateById(id);
  // Yüklü koleksiyon eseri: hücresiz üst bilgi değil, bellekteki tam şablon
  const [full, setFull] = useState<Template | null>((meta && loadedTemplate(meta)) ?? null);
  const [err, setErr] = useState('');
  /** Eser sıfırlanınca boyama ekranı sıfırdan kurulur (eski oturum kaydetmeden kapanmıştır). */
  const [gen, setGen] = useState(0);
  // Sırayla açılan kişisel koleksiyonda henüz sırası gelmeyen eser açılmaz
  const { pdata, progress: allProgress } = useApp();
  const seqLock = useMemo(() => {
    const done = (tid: string) => !!allProgress.get(tid)?.completedAt;
    const c = pdata.collections.find((x) => x.sequential && x.items.includes(id) && !itemUnlocked(x, x.items.indexOf(id), done));
    return c?.name;
  }, [pdata, allProgress, id]);
  useEffect(() => {
    if (!meta || (full && full.id === id)) return;
    let alive = true;
    ensureTemplate(meta).then((t) => alive && setFull(t)).catch((e) => alive && setErr((e as Error).message));
    return () => { alive = false; };
  }, [id]); // eslint-disable-line
  if (!meta || err) return (
    <div className="page"><Empty icon="image" title={err ? 'Bu boyama yüklenemedi' : 'Bu boyama bulunamadı'} text={err ? 'İnternete bağlanıp bir kez açınca çevrimdışı da çalışır.' : undefined} action={<button className="btn soft" onClick={() => go('')}>Ana sayfa</button>} /></div>
  );
  if (!full || full.id !== id) return <div className="page"><Loading text="Hazırlanıyor…" /></div>;
  if (seqLock) return (
    <div className="page"><Empty icon="lock" title="Sırası henüz gelmedi" text={`Bu eser “${seqLock}” koleksiyonunda sırayla açılıyor; önceki eser bitince açılacak.`} action={<button className="btn soft" onClick={() => back('surprizler')}>Geri</button>} /></div>
  );
  return <PaintInner key={`${id}:${gen}`} t={full} onReset={() => setGen((g) => g + 1)} />;
}

/** Bölüme girişte rahat çalışma ölçeği (hücre başına CSS pikseli): numaralar okunur, parmakla dokunulur. */
const WORK_MIN = 12, WORK_SCALE = 22, WORK_SCALE_TABLET = 18;

const EMPTY: SessionState = { painted: 0, total: 1, remaining: [], selected: 0, complete: false, canUndo: false, mystery: true, inputMode: 'tap', lastRecognition: null, usingPen: false, justCompleted: false, partialCells: 0, panMode: false, remainingInView: [], paletteVisible: [], sections: null, totalPct: 0 };

function PaintInner({ t, onReset }: { t: Template; onReset(): void }) {
  const { settings, setSettings, refreshProgress, toggleFavorite, favorites, pdata, progress, mysteryIds } = useApp();
  // Bu eserin tamamlanmasıyla açılan (henüz okunmamış) mektup
  const newLetter = pdata.letters.find((l) => !pdata.log.letters[l.id] && (l.unlock.templateId === t.id || (l.unlock.collectionId && pdata.collections.find((c) => c.id === l.unlock.collectionId)?.items.includes(t.id)))
    && letterReady(l, { today: dayKey(), isDone: (x) => x === t.id || !!progress.get(x)?.completedAt, collections: pdata.collections }));
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [session, setSession] = useState<PaintSession | null>(null);
  const [toast, setToast] = useState<{ text: string; k: number } | null>(null);
  const [finalUrl, setFinalUrl] = useState<string | null>(null);
  /** Büyük görsel ilk kez açılıyorsa oyun biçimi sorulur. */
  const [askMode, setAskMode] = useState(false);
  const [mode, setMode] = useState<null | { sections: boolean }>(null);
  const [menu, setMenu] = useState(false);
  const [focus, setFocus] = useState(false);
  const [askReset, setAskReset] = useState(false);
  const [secSheet, setSecSheet] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    let s: PaintSession | null = null;
    let ro: ResizeObserver | null = null;
    let cancelled = false;
    void requestPersistence();
    getProgress(t.id).then((p) => {
      if (cancelled || !canvas.current || !wrap.current) return;
      const big = sectionsAvailable(t.width, t.height);
      if (big && !p && !t.playMode && !mode) { setAskMode(true); return; }
      s = new PaintSession(canvas.current, t, p, settings, { sections: mode?.sections });
      const el = wrap.current;
      s.renderer.resize(el.clientWidth, el.clientHeight, true);
      s.restoreView();
      // Ekran geçişinde (ör. sonraki ekran yüklenirken) alan geçici olarak 0 boyuta düşebilir: yok sayılır
      // v0.8.2: yön ya da palet konumu değişince görünüm korunur — sığdırma konumundaysa yeniden
      // sığdırılır, kullanıcı yakınlaştırmışsa baktığı nokta ekranın ortasında kalır
      ro = new ResizeObserver(() => {
        const W = el.clientWidth, H = el.clientHeight;
        if (!s || W <= 0 || H <= 0) return;
        const r = s.renderer, vp = r.vp;
        if (r.animating || (vp.viewW === W && vp.viewH === H)) { r.resize(W, H); return; }
        const fit = vp.fitScale();
        const wasFit = Math.abs(vp.scale - fit) / fit < 0.02;
        const cx = (vp.viewW / 2 - vp.tx) / vp.scale, cy = (vp.viewH / 2 - vp.ty) / vp.scale;
        r.resize(W, H, wasFit);
        if (!wasFit) { const t = vp.centerOn(cx - 0.5, cy - 0.5, vp.scale); vp.tx = t.tx; vp.ty = t.ty; vp.clamp(); r.viewMoved(); }
      });
      ro.observe(el);
      setSession(s);
    });
    return () => {
      cancelled = true;
      ro?.disconnect();
      s?.destroy();
      void refreshProgress();
    };
  }, [t.id, mode]);

  useEffect(() => { session?.updateSettings(settings); }, [session, settings]);
  useEffect(() => {
    const mo = new MutationObserver(() => session?.applyTheme());
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, [session]);

  const st = useSyncExternalStore(
    (cb) => (session ? session.subscribe(cb) : () => {}),
    () => (session ? cacheState(session) : EMPTY),
  );

  useEffect(() => {
    if (st.lastRecognition && session && st.inputMode === 'brush' && t.kind === 'monochrome') setToast({ text: st.lastRecognition, k: Date.now() });
  }, [st.lastRecognition, session, st.painted]);

  // v0.8.1: bölüme girişte (açılış ya da bölüm geçişi) kamera bölümün tamamını sığdırır; büyük eserde bu,
  // telefonda hücre başına birkaç piksel demektir (numara görünmez, dokunulamaz, ekran gri bir kutu
  // gibi görünür). Bu durumda seçili rengin bölümdeki ilk hücresine rahat bir çalışma ölçeğinde
  // yakınlaşılır. Motorun boyama mantığı değişmez; yalnız kameranın ilk konumu.
  const prevPhase = useRef<string | null>(null);
  useEffect(() => {
    const ph = st.sections?.phase ?? null;
    const was = prevPhase.current;
    prevPhase.current = ph;
    if (!session || ph !== 'play' || (was !== 'intro' && was !== 'transition')) return;
    const r = session.renderer, vp = r.vp, b = session.board;
    // Kayıtlı bir görünümle (kullanıcının kendi yakınlaştırması) açıldıysa dokunulmaz: yalnız sığdırma konumu
    const fitS = vp.fitTarget().scale;
    if (vp.scale >= WORK_MIN || Math.abs(vp.scale - fitS) / fitS > 0.02) return;
    const sel = r.selected;
    let target = -1;
    for (let i = 0; i < b.cells.length && target < 0; i++) if (b.isPaintable(i) && b.cells[i] === sel) target = i;
    const bd = vp.bounds;
    const x = target >= 0 ? target % b.w : bd ? (bd.x0 + bd.x1) / 2 : b.w / 2;
    const y = target >= 0 ? Math.floor(target / b.w) : bd ? (bd.y0 + bd.y1) / 2 : b.h / 2;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Tablette (≥ 900 px) Apple Pencil için daha geniş bir alan: hücre biraz daha küçük
    const work = innerWidth >= 900 ? WORK_SCALE_TABLET : WORK_SCALE;
    void r.animateTo(vp.centerOn(x, y, work), reduce ? 0 : 520).then(() => { vp.clamp(); r.viewMoved(); });
  }, [st.sections?.phase, session]); // eslint-disable-line

  useEffect(() => {
    if (!st.justCompleted || !session) return;
    setFocus(false);
    session.exportPng().then((b) => setFinalUrl(URL.createObjectURL(b)));
  }, [st.justCompleted, session]);

  // v0.8.2: "Otomatik" palet konumu — geniş ekranda (≥ 900 px) eser, yan palette daha büyük
  // görünüyorsa palet tuvalin sağına alınır; aksi hâlde altta kalır. Yön değişiminde yeniden seçilir.
  const [vw, setVw] = useState(() => ({ w: innerWidth, h: innerHeight }));
  useEffect(() => {
    const on = () => setVw({ w: innerWidth, h: innerHeight });
    addEventListener('resize', on); addEventListener('orientationchange', on);
    return () => { removeEventListener('resize', on); removeEventListener('orientationchange', on); };
  }, []);
  const side = settings.paletteSide === 'auto' ? autoSide(vw.w, vw.h, t.width, t.height) : settings.paletteSide;

  const pct = Math.floor((st.painted / Math.max(1, st.total)) * 100);
  const sealed = isSealed(t, mysteryIds);
  const title = st.complete ? cleanTitle(t.title, t.custom ? 'Bize Özel Bir Anı' : 'Adsız eser') : cardTitle(t, undefined, sealed);
  const isMono = t.kind === 'monochrome';
  const fav = favorites.includes(t.id);

  // Fırça kalınlığı: ince / orta / kalın (renkli: hücre oranı; monokrom: mürekkep çarpanı)
  const BRUSH = isMono ? [0.7, 1, 1.4] : [0.28, 0.42, 0.62];
  const cur = isMono ? settings.penWidth : settings.brushSize;
  const bi = BRUSH.reduce((best, v, k) => (Math.abs(v - cur) < Math.abs(BRUSH[best] - cur) ? k : best), 0);
  const brushDot = 6 + bi * 5;
  const cycleBrush = () => {
    const next = BRUSH[(bi + 1) % BRUSH.length];
    setSettings(isMono ? { penWidth: next } : { brushSize: next });
  };
  const SIDES = ['bottom', 'right', 'left'] as const;
  const cycleSide = () => setSettings({ paletteSide: SIDES[(SIDES.indexOf(side as (typeof SIDES)[number]) + 1) % SIDES.length] });

  /** Eseri sıfırla: oturum kaydetmeden kapanır → kayıt silinir → ekran sıfırdan kurulur. */
  const resetWork = async () => {
    setResetting(true);
    await session?.discard();
    await deleteProgress(t.id);
    await refreshProgress();
    onReset();
  };

  const download = async () => {
    if (!session) return;
    await shareOrDownload(await session.exportPng(), `${slug(cleanTitle(t.title, 'boyama'))}.png`);
  };
  const leave = () => back(t.miniCategory ? 'mini' : t.kind === 'color' ? 'dunya/color' : 'dunya/monochrome');

  const progressText = st.sections && !st.complete
    ? `Bölüm ${Math.max(1, st.sections.active + 1)}/4 · %${st.sections.activePct} · ${st.sections.activeLeft.toLocaleString('tr-TR')} hücre kaldı`
    : st.complete ? 'Tamamlandı ♡' : `%${pct} · ${(st.total - st.painted).toLocaleString('tr-TR')} hücre kaldı`;

  return (
    <div className={'paint side-' + side + (focus ? ' focus' : '')}>
      {!focus && (
        <div className="paint-top">
          <button className="icon-btn" onClick={leave} aria-label="Geri"><Icon name="back" /></button>
          <div className="title">
            <b>{title}</b>
            <span>{progressText}</span>
            {!st.complete && <div className="tbar" role="progressbar" aria-label={`Genel ilerleme %${st.sections ? st.totalPct : pct}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={st.sections ? st.totalPct : pct}><i style={{ ['--p' as string]: `${st.sections ? st.totalPct : pct}%` }} /></div>}
          </div>
          <div className="actions">
            {st.sections && !st.complete && (
              <button className="minimap" onClick={() => setSecSheet(true)} aria-label={`Bölüm ${st.sections.active + 1} / 4 · bölümleri göster`} title="Bölümler">
                {[0, 1, 2, 3].map((k) => (
                  <i key={k} className={(st.sections!.done[k] ? 'done' : '') + (k === st.sections!.active ? ' active' : '')}>{st.sections!.done[k] ? '✓' : k + 1}</i>
                ))}
              </button>
            )}
            <button className={'icon-btn' + (fav ? ' on' : '')} onClick={() => toggleFavorite(t.id)} aria-label="Favori" aria-pressed={fav}><Icon name="heart" filled={fav} /></button>
            <button className={'icon-btn' + (menu ? ' on' : '')} onClick={() => setMenu(true)} aria-label="Diğer seçenekler" aria-haspopup="dialog"><Icon name="more" /></button>
          </div>
        </div>
      )}

      <div className="canvas-wrap" ref={wrap}>
        <canvas ref={canvas} aria-label="Boyama alanı" className={st.panMode ? 'pan-mode' : ''} />
        {st.panMode && <div className="pan-hint">Kaydırma modu · tek parmakla resmi taşı</div>}
        {toast && <div className="toast" role="status" aria-live="polite" key={toast.k}>{toast.text}</div>}
        {st.sections?.message && <div className="section-banner" key={st.sections.message}>{st.sections.message}</div>}
        {focus && <button className="btn small focus-exit" onClick={() => setFocus(false)}><Icon name="focus" /> Odaktan çık</button>}
        {!focus && (
          <div className="float-ctrl" role="group" aria-label="Görünüm">
            <div className="zoom-group">
              <button className="icon-btn" onClick={() => session?.zoom(1.5)} aria-label="Yakınlaştır"><Icon name="plus" /></button>
              <button className="icon-btn" onClick={() => session?.zoom(1 / 1.5)} aria-label="Uzaklaştır"><Icon name="minus" /></button>
            </div>
            <button className="icon-btn" onClick={() => session?.fit()} aria-label="Sığdır"><Icon name="fit" /></button>
          </div>
        )}
      </div>

      {!st.complete && (
        <div className={'palette-dock side-' + side}>
          <div className="palette-tools">
            <div className="segmented mode-toggle" role="radiogroup" aria-label="Boyama yöntemi">
              <button className={st.inputMode === 'tap' ? 'on' : ''} role="radio" aria-checked={st.inputMode === 'tap'} aria-label="Dokun"
                onClick={() => { session?.setInputMode('tap'); setSettings({ inputMode: 'tap' }); }}>
                <Icon name="tap" /><span className="lbl">Dokun</span>
              </button>
              <button className={st.inputMode === 'brush' ? 'on' : ''} role="radio" aria-checked={st.inputMode === 'brush'} aria-label={isMono ? 'Çiz' : 'Boya'}
                onClick={() => { session?.setInputMode('brush'); setSettings({ inputMode: 'brush' }); }}>
                <Icon name="brush" /><span className="lbl">{isMono ? 'Çiz' : 'Boya'}</span>
              </button>
            </div>
            <div className="tool-btns">
              {st.inputMode === 'brush' && (
                <button className="icon-btn small" onClick={cycleBrush} aria-label="Fırça kalınlığı" title="Fırça kalınlığı">
                  <span className="brush-dot" style={{ width: brushDot, height: brushDot }} />
                </button>
              )}
              <button className="icon-btn small" onClick={() => session?.undo()} disabled={!st.canUndo} aria-label="Geri al"><Icon name="undo" /></button>
              <button className={'icon-btn small' + (st.panMode ? ' on' : '')} onClick={() => session?.setPanMode(!st.panMode)}
                aria-label={st.panMode ? 'Kaydırma modu açık: tek parmakla resmi taşı' : 'Kaydırma modu'} aria-pressed={st.panMode} title="Kaydırma modu (el)">
                <Icon name="hand" />
              </button>
              <button className="icon-btn small side-btn" onClick={cycleSide} aria-label="Paleti taşı" title="Paleti kenara taşı"><Icon name="sidebar" /></button>
            </div>
          </div>
          <div className={'palette' + (settings.bigPalette ? ' big' : '')} role="listbox" aria-label="Palet">
            {t.palette.map((entry, i) => {
              // Bölümlü modda yalnızca etkin bölümde kullanılan renk/semboller; numaralar global
              if (st.paletteVisible.length && !st.paletteVisible[i]) return null;
              const left = st.remainingInView[i] ?? st.remaining[i] ?? 0;
              if (settings.hideDoneColors && left === 0 && i !== st.selected) return null;
              const cls = 'swatch' + (isMono ? ' mono' : '') + (i === st.selected ? ' sel' : '') + (left === 0 ? ' done' : '');
              return (
                <button key={i} className={cls} onClick={() => session?.select(i)} role="option" aria-selected={i === st.selected} aria-label={`${isMono ? i : i + 1} numara, ${left ? `${left} kaldı` : 'tamamlandı'}`}>
                  {isMono && t.kind === 'monochrome' ? (
                    <span className="dot"><SymbolGlyph system={t.symbolSet} id={(entry as { symbol: string }).symbol} /><span className="num">{i}</span></span>
                  ) : (
                    <ColorDot hex={(entry as { hex: string }).hex} n={i + 1} />
                  )}
                  <span className="left">{left ? left.toLocaleString('tr-TR') : ''}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <Sheet open={menu} onClose={() => setMenu(false)} title={title} label="Boyama seçenekleri">
        <div className="menu-list" role="menu">
          {!st.complete && (
            <button role="menuitem" aria-label="İpucu" onClick={() => { setMenu(false); session?.hint(); }}>
              <Icon name="bulb" /><span>İpucu<small>Kalan bir hücreyi göster</small></span>
            </button>
          )}
          {!st.complete && (
            <button role="menuitem" aria-label={st.mystery ? 'Gizemli mod açık' : 'Normal mod'} onClick={() => session?.toggleMystery()}>
              <Icon name={st.mystery ? 'eyeOff' : 'eye'} /><span>{st.mystery ? 'Soluk önizlemeyi göster' : 'Önizlemeyi gizle'}<small>{st.mystery ? 'Gizemli mod açık: resim boyadıkça belirir' : 'Boyanacak hücrelerde soluk renkler görünür'}</small></span>
            </button>
          )}
          {!st.complete && (
            <button role="menuitem" onClick={() => { setMenu(false); setFocus(true); }}>
              <Icon name="focus" /><span>Odak modu<small>Üst çubuk gizlenir; palet ve geri al kalır</small></span>
            </button>
          )}
          {!st.complete && (
            <button role="menuitemcheckbox" aria-checked={settings.hideDoneColors} onClick={() => setSettings({ hideDoneColors: !settings.hideDoneColors })}>
              <Icon name="check" /><span>{settings.hideDoneColors ? 'Biten renkleri göster' : 'Biten renkleri gizle'}<small>Paletten tamamlanan renkler kalkar</small></span>
            </button>
          )}
          {!st.complete && (
            <button role="menuitemcheckbox" aria-checked={settings.bigPalette} onClick={() => setSettings({ bigPalette: !settings.bigPalette })}>
              <Icon name="palette" /><span>{settings.bigPalette ? 'Normal palet' : 'Büyük palet'}<small>Renk dairelerinin boyutu</small></span>
            </button>
          )}
          {st.complete && (
            <button role="menuitem" onClick={() => { setMenu(false); void download(); }}>
              <Icon name="download" /><span>PNG kaydet<small>Fotoğraflara kaydet ya da paylaş</small></span>
            </button>
          )}
          <button role="menuitem" className="danger" disabled={!session} onClick={() => { setMenu(false); setAskReset(true); }}>
            <Icon name="reset" /><span>Eseri sıfırla<small>Bu eser baştan başlar</small></span>
          </button>
        </div>
      </Sheet>

      <Sheet open={secSheet && !!st.sections} onClose={() => setSecSheet(false)} title="Bölümler" label="Bölümler">
        <p className="muted small">Resim dört bölüme ayrıldı; bölümler sırayla açılır. Bir bölüm bitince kamera kendiliğinden sonrakine geçer. Genel ilerleme %{st.totalPct}.</p>
        <div className="sec-list">
          {session?.board.sections && [0, 1, 2, 3].map((k) => {
            const b = session.board, tot = b.secTotal[k], done = b.secPainted[k];
            const state = st.sections!.done[k] ? 'Tamamlandı' : k === st.sections!.active ? 'Şu an boyanıyor' : k < st.sections!.active ? '' : 'Sırası gelince açılır';
            return (
              <div key={k} className={'sec-row' + (k === st.sections!.active ? ' on' : '') + (st.sections!.done[k] ? ' done' : '')}>
                <span className="sec-num">{st.sections!.done[k] ? <Icon name="check" /> : k + 1}</span>
                <span className="lbl"><b>{k + 1}. bölüm</b><small>{state} · %{tot ? Math.floor((done / tot) * 100) : 0}</small></span>
                <Bar label={`${k + 1}. bölüm`} pct={tot ? (done / tot) * 100 : 0} />
              </div>
            );
          })}
        </div>
      </Sheet>

      {askReset && (
        <Dialog role="alertdialog" labelledBy="reset-title" onClose={() => !resetting && setAskReset(false)}>
          <h2 id="reset-title">Eseri sıfırla</h2>
          <p className="muted"><b>{title}</b> baştan başlayacak. Bu işlem geri alınamaz.</p>
          <ul className="reset-list">
            <li><b>Silinecek:</b> boyanan {st.painted.toLocaleString('tr-TR')} hücre{st.partialCells ? `, yarım boyanmış ${st.partialCells} hücre` : ''}{isMono ? ', el çizimleri' : ''}{st.sections ? ', bölüm ilerlemesi' : ''}, boyama süresi ve son görünüm{st.complete ? '; tamamlanmış hâli albümden kalkar' : ''}.</li>
            <li><b>Korunacak:</b> eserin kendisi, favorin, ayarların ve diğer eserlerdeki ilerleme.</li>
          </ul>
          <div className="row">
            <button className="btn soft" disabled={resetting} onClick={() => setAskReset(false)}>Vazgeç</button>
            <button className="btn danger-solid" disabled={resetting} onClick={resetWork}>{resetting ? 'Sıfırlanıyor…' : 'Sıfırla'}</button>
          </div>
        </Dialog>
      )}

      {askMode && (
        <Dialog>
          <h2>Nasıl boyamak istersin?</h2>
          <p className="muted">Bu büyük bir resim. Dört parçaya bölünürse her parça kısa bir oturumda biter.</p>
          <div className="choice-list">
            <button className="choice on" onClick={() => { setAskMode(false); setMode({ sections: true }); }}>
              <span className="mini4"><i /><i /><i /><i /></span>
              <span><b>Bölüm Bölüm Boya</b><small>Önerilen · resim dört parçaya ayrılır; sırayla tamamlarsın</small></span>
            </button>
            <button className="choice" onClick={() => { setAskMode(false); setMode({ sections: false }); }}>
              <span className="mini1" />
              <span><b>Tüm Resmi Boya</b><small>Bütün resim tek seferde açık</small></span>
            </button>
          </div>
        </Dialog>
      )}

      {st.justCompleted && session && (
        <>
          {settings.celebrations && <Celebration />}
          <Dialog onClose={() => session.ackCompletion()}>
            <h2>{title}</h2>
            <p className="muted tiny">Tamamlandı · {formatDuration(session.seconds)}</p>
            {finalUrl && <img className="final" src={finalUrl} alt={title} />}
            {t.revealMessage && <div className="note">{t.revealMessage}</div>}
            {newLetter && <button className="btn soft block" style={{ marginTop: 6 }} onClick={() => go('mektup/' + encodeURIComponent(newLetter.id))}><Icon name="letter" /> Bir mektup açıldı · Oku</button>}
            <div className="row">
              <button className="btn soft" onClick={download}><Icon name="download" /> PNG kaydet</button>
              <button className="btn soft" onClick={() => toggleFavorite(t.id)}><Icon name="heart" filled={fav} /> Favori</button>
            </div>
            <div className="stack"><button className="btn primary block" onClick={() => session.ackCompletion()}>Seyret</button></div>
            {t.twinId && <p className="tiny muted" style={{ marginTop: 14 }}>Bu resmin {t.kind === 'color' ? 'siyah-beyaz sembol' : 'renkli piksel'} versiyonu da var. <a href={`#/boya/${t.twinId}`}>Onu da boya →</a></p>}
          </Dialog>
        </>
      )}
    </div>
  );
}

// useSyncExternalStore aynı referansı bekler: durum değişmedikçe aynı nesneyi döndür
const stateCache = new WeakMap<PaintSession, { key: string; st: SessionState }>();
function cacheState(s: PaintSession): SessionState {
  const st = s.getState();
  const key = JSON.stringify(st);
  const hit = stateCache.get(s);
  if (hit && hit.key === key) return hit.st;
  stateCache.set(s, { key, st });
  return st;
}

/** Yan (200 px) ve alt (~150 px) palette eserin sığma ölçeğini karşılaştırır. */
export function autoSide(w: number, h: number, cw: number, ch: number): 'right' | 'bottom' {
  if (w < 900) return 'bottom';
  const top = 64, pad = 32;
  const side = Math.min((w - 200 - pad) / cw, (h - top - pad) / ch);
  const bottom = Math.min((w - pad) / cw, (h - top - 150 - pad) / ch);
  return side > bottom * 1.04 ? 'right' : 'bottom';
}

function ColorDot({ hex, n }: { hex: string; n: number }) {
  const c = textOn(hex);
  return <span className={'dot' + (c.halo ? ' halo' : '')} style={{ background: hex, color: c.color, ...(c.halo ? { ['--halo' as string]: c.halo } : {}) }}>{n}</span>;
}

/** Renk numarasının yazı rengi: eser rengi değişmez; beyaz ve koyu mürekkepten kontrastı yüksek olan seçilir.
 *  v0.8.2 G5: ikisi de 4.5:1'e ulaşamıyorsa (orta tonlar) numara zıt renkte ince bir haleyle okunur. */
function textOn(hex: string): { color: string; halo?: string } {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
  const onWhite = 1.05 / (L + 0.05), onInk = (L + 0.05) / 0.0617; // #2a2230 göreli parlaklığı ≈ 0.0117
  const white = onWhite >= onInk;
  const best = Math.max(onWhite, onInk);
  return { color: white ? '#ffffff' : '#2a2230', halo: best < 4.5 ? (white ? 'rgba(42, 34, 48, 0.85)' : 'rgba(255, 255, 255, 0.85)') : undefined };
}
