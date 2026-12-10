/**
 * v0.8.0 Albümüm: tamamlanan eserlerin kişisel galerisi (büyük görseller, filtre, sıralama, tam ekran
 * seyretme, kaydetme/paylaşma, kolaj) ve ayrı sekmede yarım kalan eserler. Yolculuğum'a buradan da
 * ulaşılır.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { collectionById } from '../../content/collections';
import { allTemplates, ensureTemplate } from '../../content/registry';
import { categoryById, categoryOf } from '../../content/categories';
import type { Progress, Template } from '../../core/types';
import { canvasToBlob, renderCollage, renderFinalCanvas } from '../../engine/export';
import { deleteProgress } from '../../storage/db';
import { Icon } from '../components/Icon';
import { TemplateCard } from '../components/TemplateCard';
import { cleanTitle, Thumb } from '../components/Thumb';
import { go } from '../router';
import { useApp } from '../store';
import { formatDate, formatDuration, shareOrDownload, slug } from '../util';
import { Chips, Dialog, Empty, Segmented, Sheet, TopBar, useFocusTrap, useSticky } from '../kit';
import { art } from '../art';

type Filter = 'all' | 'color' | 'monochrome' | 'mini' | 'own' | 'fav';
type Sort = 'new' | 'old' | 'name';
const titleOf = (t: Template) => cleanTitle(t.title, t.custom ? 'Bize Özel Bir Anı' : 'Adsız eser');

export function Gallery({ initial }: { initial?: string }) {
  const { progress, favorites, toggleFavorite, refreshProgress, customVersion, settings, mysteryIds } = useApp();
  const [tab, setTab] = useSticky<'done' | 'progress'>('album:tab', initial === 'yarim' ? 'progress' : 'done');
  const [filter, setFilter] = useSticky<Filter>('album:filter', initial === 'favoriler' ? 'fav' : 'all');
  const [sort, setSort] = useSticky<Sort>('album:sort', 'new');
  const [sortSheet, setSortSheet] = useState(false);
  const [view, setView] = useState<Template | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const [askRepaint, setAskRepaint] = useState(false);
  useEffect(() => { if (initial === 'favoriler') { setTab('done'); setFilter('fav'); } else if (initial === 'yarim') setTab('progress'); }, [initial]); // eslint-disable-line
  const all = useMemo(() => allTemplates(), [customVersion]);
  const done = useMemo(() => all.map((t) => ({ t, p: progress.get(t.id) })).filter((x): x is { t: Template; p: Progress } => !!x.p?.completedAt), [all, progress]);
  const going = useMemo(() => all.map((t) => ({ t, p: progress.get(t.id) })).filter((x): x is { t: Template; p: Progress } => !!x.p && !x.p.completedAt && x.p.paintedCount > 0).sort((a, b) => b.p.updatedAt - a.p.updatedAt), [all, progress]);
  const shown = done
    .filter(({ t }) => filter === 'all' ? true : filter === 'fav' ? favorites.includes(t.id) : filter === 'mini' ? !!t.miniCategory : filter === 'own' ? !!t.custom : t.kind === filter && !t.miniCategory)
    .sort((a, b) => sort === 'name' ? titleOf(a.t).localeCompare(titleOf(b.t), 'tr') : sort === 'old' ? (a.p.completedAt ?? 0) - (b.p.completedAt ?? 0) : (b.p.completedAt ?? 0) - (a.p.completedAt ?? 0));
  // Favoriler: bitmemiş favoriler de görünsün (boyamaya dönmek için)
  const favUnfinished = filter === 'fav' ? all.filter((t) => favorites.includes(t.id) && !progress.get(t.id)?.completedAt) : [];

  const collage = async () => {
    const items = await Promise.all(done.filter(({ t }) => sel.includes(t.id)).map(async (x) => ({ ...x, t: await ensureTemplate(x.t) })));
    if (!items.length) return;
    const c = renderCollage(items);
    await shareOrDownload(await canvasToBlob(c, 'image/jpeg', 0.92), 'renkli-anlar-kolaj.jpg');
    setSelecting(false);
    setSel([]);
  };

  return (
    <div className="page album">
      <TopBar large title="Albümüm" sub={`${done.length} tamamlanan eser`}
        actions={<>
          {done.length > 1 && tab === 'done' && <button className={'icon-btn' + (selecting ? ' on' : '')} onClick={() => { setSelecting(!selecting); setSel([]); }} aria-label="Kolaj oluştur"><Icon name="collage" /></button>}
          <button className="icon-btn" onClick={() => go('yolculuk')} aria-label="Yolculuğum"><Icon name="trophy" /></button>
        </>} />

      <Segmented block label="Albüm" value={tab} onChange={(v) => setTab(v)} options={[['done', `Tamamlananlar`], ['progress', `Yarım kalanlar${going.length ? ` · ${going.length}` : ''}`]]} />

      {tab === 'progress' ? (
        going.length === 0
          ? <Empty art={art.kitty()} title="Yarım kalan eser yok" text="Başladığın ama bitirmediğin boyamalar burada bekler." action={<button className="btn soft" onClick={() => go('kesfet')}>Keşfet</button>} />
          : <div className="grid-cards section">{going.map(({ t, p }) => <TemplateCard key={t.id} t={t} p={p} />)}</div>
      ) : (
        <>
          {done.length > 0 && (
            <div className="lib-row section" style={{ marginTop: 14 }}>
              <Chips label="Albüm filtresi" value={filter} onChange={setFilter} options={[['all', 'Tümü'], ['fav', 'Favoriler'], ['color', 'Renkli'], ['monochrome', 'Siyah-beyaz'], ['mini', 'Mini'], ['own', 'Kişisel']]} />
              <button className="icon-btn" onClick={() => setSortSheet(true)} aria-label="Sırala"><Icon name="sort" /></button>
            </div>
          )}
          {selecting && (
            <div className="notice" style={{ marginTop: 12, alignItems: 'center', justifyContent: 'space-between' }}>
              <span>Kolaj için en fazla 9 eser seç ({sel.length})</span>
              <button className="btn primary small" disabled={!sel.length} onClick={collage}>Kolajı oluştur</button>
            </div>
          )}
          {shown.length === 0 && favUnfinished.length === 0 ? (
            <Empty art={art.frame()} title={done.length ? 'Bu seçimde eser yok' : 'Albümün seni bekliyor'}
              text={done.length ? 'Başka bir filtre dene.' : 'Tamamladığın her boyama burada, küçük bir sergi gibi saklanır.'}
              action={done.length ? <button className="btn soft" onClick={() => setFilter('all')}>Tümünü göster</button> : <button className="btn primary" onClick={() => go('kesfet')}>Boyamaya başla</button>} />
          ) : (
            <div className="grid-cards album-grid section">
              {shown.map(({ t, p }) => {
                const on = sel.includes(t.id);
                return (
                  <button key={t.id} className="tcard" aria-label={titleOf(t)} onClick={() => {
                    if (!selecting) return setView(t);
                    setSel(on ? sel.filter((x) => x !== t.id) : sel.length < 9 ? [...sel, t.id] : sel);
                  }}>
                    <div className={'thumb' + (t.miniCategory || t.calendarDay ? ' mini' : '')}><Thumb t={t} p={p} />
                      {selecting && <span className={'select-dot' + (on ? ' on' : '')}>{on ? '✓' : ''}</span>}
                      {favorites.includes(t.id) && !selecting && <span className="fav"><Icon name="heart" filled /></span>}
                    </div>
                    <div className="meta"><b>{titleOf(t)}</b></div>
                  </button>
                );
              })}
              {favUnfinished.map((t) => <TemplateCard key={t.id} t={t} p={progress.get(t.id)} />)}
            </div>
          )}
        </>
      )}

      <Sheet open={sortSheet} onClose={() => setSortSheet(false)} title="Sırala">
        <div className="menu-list" role="menu">
          {([['new', 'En yeni önce'], ['old', 'En eski önce'], ['name', 'Ada göre']] as [Sort, string][]).map(([k, l]) => (
            <button key={k} role="menuitemradio" aria-checked={sort === k} onClick={() => { setSort(k); setSortSheet(false); }}>
              <Icon name={sort === k ? 'check' : 'sort'} /><span>{l}</span>
            </button>
          ))}
        </div>
      </Sheet>

      {view && (
        <Viewer t={view} p={progress.get(view.id)!} fav={favorites.includes(view.id)} gray={settings.monoPreview === 'gray'} sealedBefore={mysteryIds.has(view.id)}
          onFav={() => toggleFavorite(view.id)} onClose={() => setView(null)} onRepaint={() => setAskRepaint(true)} />
      )}
      {askRepaint && view && (
        <Dialog role="alertdialog" onClose={() => setAskRepaint(false)}>
          <h2>Yeniden boya</h2>
          <p className="muted">Bu eser baştan başlar; albümdeki tamamlanmış hâli kalkar. Favorin ve diğer eserler korunur.</p>
          <div className="row">
            <button className="btn soft" onClick={() => setAskRepaint(false)}>Vazgeç</button>
            <button className="btn danger-solid" onClick={async () => { const id = view.id; setAskRepaint(false); setView(null); await deleteProgress(id); await refreshProgress(); go('boya/' + encodeURIComponent(id)); }}>Baştan boya</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function Viewer({ t, p, fav, gray, onFav, onClose, onRepaint }: { t: Template; p: Progress; fav: boolean; gray: boolean; sealedBefore?: boolean; onFav(): void; onClose(): void; onRepaint(): void }) {
  const [url, setUrl] = useState<string>('');
  useEffect(() => {
    let u = '', alive = true;
    ensureTemplate(t).then((full) => canvasToBlob(renderFinalCanvas(full, p, 1400, gray && t.kind === 'monochrome'))).then((b) => { if (!alive) return; u = URL.createObjectURL(b); setUrl(u); }).catch(() => {});
    return () => { alive = false; if (u) URL.revokeObjectURL(u); };
  }, [t, p, gray]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [onClose]);
  const trap = useRef<HTMLDivElement>(null);
  useFocusTrap(trap);
  const name = titleOf(t);
  const save = async () => shareOrDownload(await canvasToBlob(renderFinalCanvas(await ensureTemplate(t), p, 2400, gray && t.kind === 'monochrome')), `${slug(name)}.png`);
  const where = collectionById(t.collection)?.private ? collectionById(t.collection)!.name : t.miniCategory ? 'Mini Boyama Dünyası' : t.calendarDay ? 'Anı Takvimi' : (categoryById(categoryOf(t) ?? '')?.name ?? 'Bize Özel');
  return (
    <div ref={trap} tabIndex={-1} className="viewer" role="dialog" aria-modal="true" aria-label={name}>
      <TopBar title={name} onBack={onClose} actions={<button className={'icon-btn' + (fav ? ' on' : '')} onClick={onFav} aria-label="Favori" aria-pressed={fav}><Icon name="heart" filled={fav} /></button>} />
      <div className="stage">{url && <img src={url} alt={name} />}</div>
      <div className="info">
        {where} · {formatDate(p.completedAt!)} · {formatDuration(p.seconds)}
        {t.revealMessage && <p className="serif" style={{ fontStyle: 'italic', color: 'var(--ink)', marginTop: 6 }}>“{t.revealMessage}”</p>}
      </div>
      <div className="row">
        <button className="btn primary" onClick={save}><Icon name="share" /> Kaydet ya da paylaş</button>
        <button className="btn soft" onClick={onRepaint}><Icon name="refresh" /> Yeniden boya</button>
      </div>
    </div>
  );
}
