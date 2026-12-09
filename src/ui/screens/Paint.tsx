import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { ensureTemplate, loadedTemplate, templateById } from '../../content/registry';
import type { Template } from '../../core/types';
import { PaintSession, type SessionState } from '../../engine/PaintSession';
import { deleteProgress, getProgress, requestPersistence } from '../../storage/db';
import { Icon } from '../components/Icon';
import { SymbolGlyph } from '../components/SymbolGlyph';
import { displayTitle } from '../components/Thumb';
import { Celebration } from '../components/Celebration';
import { back, go } from '../router';
import { useApp } from '../store';
import { formatDuration, shareOrDownload, slug } from '../util';
import { sectionsAvailable } from '../../imaging/profiles';
import { itemUnlocked, letterReady } from '../../core/personal';
import { dayKey } from '../../core/journey';

export function Paint({ id }: { id: string }) {
  const meta = templateById(id);
  // Yüklü koleksiyon eseri: hücresiz üst bilgi değil, bellekteki tam şablon (v0.6.0 düzeltmesi)
  const [full, setFull] = useState<Template | null>((meta && loadedTemplate(meta)) ?? null);
  const [err, setErr] = useState('');
  /** Eser sıfırlanınca boyama ekranı sıfırdan kurulur (eski oturum kaydetmeden kapanmıştır). */
  const [gen, setGen] = useState(0);
  // v0.7.0: sırayla açılan kişisel koleksiyonda henüz sırası gelmeyen eser açılmaz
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
    <div className="page"><div className="empty"><p>{err ? 'Bu boyama yüklenemedi. İnternete bağlanıp bir kez açınca çevrimdışı da çalışır.' : 'Bu boyama bulunamadı.'}</p><button className="btn" onClick={() => go('')}>Ana sayfa</button></div></div>
  );
  if (!full || full.id !== id) return <div className="page"><div className="empty"><p className="muted">Hazırlanıyor…</p></div></div>;
  if (seqLock) return (
    <div className="page"><div className="empty"><Icon name="lock" /><p>Bu eser “{seqLock}” koleksiyonunda sırayla açılıyor; önceki eser bitince açılacak.</p><button className="btn" onClick={() => back('surprizler')}>Geri</button></div></div>
  );
  return <PaintInner key={`${id}:${gen}`} t={full} onReset={() => setGen((g) => g + 1)} />;
}

const EMPTY: SessionState = { painted: 0, total: 1, remaining: [], selected: 0, complete: false, canUndo: false, mystery: true, inputMode: 'tap', lastRecognition: null, usingPen: false, justCompleted: false, partialCells: 0, panMode: false, remainingInView: [], paletteVisible: [], sections: null, totalPct: 0 };

function PaintInner({ t, onReset }: { t: Template; onReset(): void }) {
  const { settings, setSettings, refreshProgress, toggleFavorite, favorites, pdata, progress } = useApp();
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
  const [askReset, setAskReset] = useState(false);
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
      ro = new ResizeObserver(() => s?.renderer.resize(el.clientWidth, el.clientHeight));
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

  useEffect(() => {
    if (!st.justCompleted || !session) return;
    session.exportPng().then((b) => setFinalUrl(URL.createObjectURL(b)));
  }, [st.justCompleted, session]);

  const pct = Math.floor((st.painted / Math.max(1, st.total)) * 100);
  const progressLike = st.complete ? { completedAt: 1 } : { mystery: st.mystery };
  const title = displayTitle(t, progressLike as never);
  const isMono = t.kind === 'monochrome';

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
  const cycleSide = () => setSettings({ paletteSide: SIDES[(SIDES.indexOf(settings.paletteSide) + 1) % SIDES.length] });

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
    await shareOrDownload(await session.exportPng(), `${slug(t.title)}.png`);
  };

  return (
    <div className={'paint side-' + settings.paletteSide}>
      <div className="paint-top">
        <button className="icon-btn" onClick={() => back(t.kind === 'color' ? 'dunya/color' : 'dunya/monochrome')} aria-label="Geri"><Icon name="back" /></button>
        <div className="title">
          <b>{title}</b>
          {st.sections && !st.complete ? (
            <span>Bölüm {Math.max(1, st.sections.active + 1)}/4 · bölüm %{st.sections.activePct} · genel %{st.totalPct} · {st.sections.activeLeft} hücre</span>
          ) : (
            <span>{st.complete ? 'Tamamlandı ♡' : `%${pct} · ${st.total - st.painted} hücre kaldı`}</span>
          )}
        </div>
        <div className="actions">
          {st.sections && !st.complete && (
            <div className="minimap" aria-label={`Bölüm ${st.sections.active + 1} / 4`} title="Bölümler">
              {[0, 1, 2, 3].map((k) => (
                <i key={k} className={(st.sections!.done[k] ? 'done' : '') + (k === st.sections!.active ? ' active' : '')}>{st.sections!.done[k] ? '✓' : k + 1}</i>
              ))}
            </div>
          )}
          {!st.complete ? (
            <>
              <button className={'icon-btn' + (st.mystery ? '' : ' on')} onClick={() => session?.toggleMystery()} aria-label={st.mystery ? 'Gizemli mod açık' : 'Normal mod'} title={st.mystery ? 'Gizemli mod: resim gizli' : 'Normal mod: soluk önizleme'}>
                <Icon name={st.mystery ? 'eyeOff' : 'eye'} />
              </button>
            </>
          ) : (
            <>
              <button className={'icon-btn' + (favorites.includes(t.id) ? ' on' : '')} onClick={() => toggleFavorite(t.id)} aria-label="Favori"><Icon name="heart" filled={favorites.includes(t.id)} /></button>
              <button className="icon-btn" onClick={download} aria-label="PNG indir"><Icon name="download" /></button>
            </>
          )}
          <button className={'icon-btn' + (menu ? ' on' : '')} onClick={() => setMenu(!menu)} aria-label="Diğer seçenekler" aria-haspopup="menu" aria-expanded={menu}><Icon name="more" /></button>
          {menu && createPortal(
            <>
              <div className="menu-scrim" onClick={() => setMenu(false)} />
              <div className="menu" role="menu">
                <button role="menuitem" className="danger" disabled={!session} onClick={() => { setMenu(false); setAskReset(true); }}>
                  <Icon name="reset" className="" /> Eseri sıfırla
                </button>
              </div>
            </>,
            document.body,
          )}
        </div>
      </div>

      <div className="canvas-wrap" ref={wrap}>
        <canvas ref={canvas} aria-label="Boyama alanı" className={st.panMode ? 'pan-mode' : ''} />
        {st.panMode && <div className="pan-hint">Kaydırma modu · tek parmakla resmi taşı</div>}
        {toast && <div className="toast" key={toast.k}>{toast.text}</div>}
        {st.sections?.message && <div className="section-banner" key={st.sections.message}>{st.sections.message}</div>}
        <div className="float-ctrl">
          {!st.complete && (
            <button className={'icon-btn' + (st.panMode ? ' on' : '')} onClick={() => session?.setPanMode(!st.panMode)}
              aria-label={st.panMode ? 'Kaydırma modu açık: tek parmakla resmi taşı' : 'Kaydırma modu'} aria-pressed={st.panMode} title="Kaydırma modu (el)">
              <Icon name="hand" />
            </button>
          )}
          <button className="icon-btn" onClick={() => session?.zoom(1.5)} aria-label="Yakınlaştır"><Icon name="plus" /></button>
          <button className="icon-btn" onClick={() => session?.zoom(1 / 1.5)} aria-label="Uzaklaştır"><Icon name="minus" /></button>
          <button className="icon-btn" onClick={() => session?.fit()} aria-label="Sığdır"><Icon name="fit" /></button>
        </div>
      </div>

      {!st.complete && (
        <div className={'palette-dock side-' + settings.paletteSide}>
          <div className="palette-tools">
            <div className="segmented mode-toggle" role="radiogroup" aria-label="Boyama yöntemi">
              <button className={st.inputMode === 'tap' ? 'on' : ''} role="radio" aria-checked={st.inputMode === 'tap'}
                onClick={() => { session?.setInputMode('tap'); setSettings({ inputMode: 'tap' }); }}>
                <Icon name="tap" className="" /> Dokun
              </button>
              <button className={st.inputMode === 'brush' ? 'on' : ''} role="radio" aria-checked={st.inputMode === 'brush'}
                onClick={() => { session?.setInputMode('brush'); setSettings({ inputMode: 'brush' }); }}>
                <Icon name="pen" className="" /> {isMono ? 'Çiz' : 'Boya'}
              </button>
            </div>
            <div className="tool-btns">
              {st.inputMode === 'brush' && (
                <button className="icon-btn small" onClick={cycleBrush} aria-label="Fırça kalınlığı" title="Fırça kalınlığı">
                  <span className="brush-dot" style={{ width: brushDot, height: brushDot }} />
                </button>
              )}
              <button className="icon-btn small side-btn" onClick={cycleSide} aria-label="Paleti taşı" title="Paleti kenara taşı"><Icon name="gallery" /></button>
              <button className="icon-btn small" onClick={() => session?.hint()} aria-label="İpucu"><Icon name="bulb" /></button>
              <button className="icon-btn small" onClick={() => session?.undo()} disabled={!st.canUndo} aria-label="Geri al"><Icon name="undo" /></button>
            </div>
          </div>
          <div className="palette" role="listbox" aria-label="Palet">
            {t.palette.map((entry, i) => {
              // Bölümlü modda yalnızca etkin bölümde kullanılan renk/semboller; numaralar global
              if (st.paletteVisible.length && !st.paletteVisible[i]) return null;
              const left = st.remainingInView[i] ?? st.remaining[i] ?? 0;
              const cls = 'swatch' + (isMono ? ' mono' : '') + (i === st.selected ? ' sel' : '') + (left === 0 ? ' done' : '');
              return (
                <button key={i} className={cls} onClick={() => session?.select(i)} role="option" aria-selected={i === st.selected} aria-label={`${isMono ? i : i + 1} numara, ${left} kaldı`}>
                  {isMono && t.kind === 'monochrome' ? (
                    <span className="dot"><SymbolGlyph system={t.symbolSet} id={(entry as { symbol: string }).symbol} /><span className="num">{i}</span></span>
                  ) : (
                    <span className="dot" style={{ background: (entry as { hex: string }).hex, color: textOn((entry as { hex: string }).hex) }}>{i + 1}</span>
                  )}
                  <span className="left">{left || '✓'}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {askReset && (
        <div className="overlay" onClick={() => !resetting && setAskReset(false)}>
          <div className="modal" role="alertdialog" aria-labelledby="reset-title" onClick={(e) => e.stopPropagation()}>
            <h2 id="reset-title">Eseri sıfırla</h2>
            <p className="muted"><b>{title}</b> baştan başlayacak. Bu işlem geri alınamaz.</p>
            <ul className="reset-list">
              <li><b>Silinecek:</b> boyanan {st.painted.toLocaleString('tr-TR')} hücre{st.partialCells ? `, yarım boyanmış ${st.partialCells} hücre` : ''}{isMono ? ', el çizimleri' : ''}{st.sections ? ', bölüm ilerlemesi' : ''}, boyama süresi ve son görünüm{st.complete ? '; tamamlanmış hâli galeriden kalkar' : ''}.</li>
              <li><b>Korunacak:</b> eserin kendisi, favorin, ayarların ve diğer eserlerdeki ilerleme.</li>
            </ul>
            <div className="row">
              <button className="btn soft" disabled={resetting} onClick={() => setAskReset(false)}>Vazgeç</button>
              <button className="btn danger-solid" disabled={resetting} onClick={resetWork}>{resetting ? 'Sıfırlanıyor…' : 'Sıfırla'}</button>
            </div>
          </div>
        </div>
      )}

      {askMode && (
        <div className="overlay">
          <div className="modal">
            <h2>Nasıl boyamak istersin?</h2>
            <p className="muted">Bu büyük bir resim ({t.width}×{t.height} = {(t.width * t.height).toLocaleString('tr-TR')} hücre).</p>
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
          </div>
        </div>
      )}

      {st.justCompleted && session && (
        <>
          {settings.celebrations && <Celebration />}
          <div className="overlay" onClick={() => session.ackCompletion()}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
              <h2>{t.title}</h2>
              <p className="muted tiny">Tamamlandı · {formatDuration(session.seconds)}</p>
              {finalUrl && <img className="final" src={finalUrl} alt={t.title} />}
              {t.revealMessage && <div className="note">{t.revealMessage}</div>}
              <div className="row">
                <button className="btn" onClick={download}><Icon name="download" /> PNG kaydet</button>
                <button className="btn soft" onClick={() => toggleFavorite(t.id)}><Icon name="heart" filled={favorites.includes(t.id)} /> Favori</button>
                <button className="btn primary" onClick={() => session.ackCompletion()}>Seyret</button>
              </div>
              {newLetter && <p style={{ marginTop: 12 }}><button className="btn soft" onClick={() => go('mektup/' + encodeURIComponent(newLetter.id))}><Icon name="letter" /> Bir mektup açıldı · Oku</button></p>}
              {t.twinId && <p className="tiny muted" style={{ marginTop: 14 }}>Bu resmin {t.kind === 'color' ? 'siyah-beyaz sembol' : 'renkli piksel'} versiyonu da var. <a href={`#/boya/${t.twinId}`}>Onu da boya →</a></p>}
            </div>
          </div>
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

function textOn(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const l = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return l > 150 ? '#2a2230' : '#ffffff';
}
