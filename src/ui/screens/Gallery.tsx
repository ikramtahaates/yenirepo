import { useEffect, useMemo, useState } from 'react';
import { collectionById } from '../../content/collections';
import { allTemplates, ensureTemplate } from '../../content/registry';
import { categoryById, categoryOf } from '../../content/categories';
import type { Progress, Template } from '../../core/types';
import { canvasToBlob, renderCollage, renderFinalCanvas } from '../../engine/export';
import { deleteProgress } from '../../storage/db';
import { Icon } from '../components/Icon';
import { Thumb } from '../components/Thumb';
import { back, go } from '../router';
import { useApp } from '../store';
import { formatDate, formatDuration, shareOrDownload, slug } from '../util';

type Tab = 'all' | 'color' | 'monochrome' | 'fav';

export function Gallery({ initial }: { initial?: string }) {
  const { progress, favorites, toggleFavorite, refreshProgress, customVersion, settings } = useApp();
  const [tab, setTab] = useState<Tab>(initial === 'favoriler' ? 'fav' : 'all');
  const [view, setView] = useState<Template | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const done = useMemo(
    () => allTemplates()
      .map((t) => ({ t, p: progress.get(t.id) }))
      .filter((x): x is { t: Template; p: Progress } => !!x.p?.completedAt)
      .sort((a, b) => (b.p.completedAt ?? 0) - (a.p.completedAt ?? 0)),
    [progress, customVersion],
  );
  const shown = done.filter(({ t }) => (tab === 'all' ? true : tab === 'fav' ? favorites.includes(t.id) : t.kind === tab));
  // Favoriler sekmesinde, bitmemiş favoriler de listelensin
  const favUnfinished = tab === 'fav' ? allTemplates().filter((t) => favorites.includes(t.id) && !progress.get(t.id)?.completedAt) : [];

  const collage = async () => {
    const items = await Promise.all(done.filter(({ t }) => sel.includes(t.id)).map(async (x) => ({ ...x, t: await ensureTemplate(x.t) })));
    if (!items.length) return;
    const c = renderCollage(items);
    await shareOrDownload(await canvasToBlob(c, 'image/jpeg', 0.92), 'renkli-anlar-kolaj.jpg');
    setSelecting(false);
    setSel([]);
  };

  return (
    <div className="page">
      <div className="topbar">
        <button className="icon-btn" onClick={() => back()} aria-label="Geri"><Icon name="back" /></button>
        <div className="title"><h1>Galerim</h1><div className="sub">{done.length} tamamlanmış boyama</div></div>
        {done.length > 1 && (
          <button className={'icon-btn' + (selecting ? ' on' : '')} onClick={() => { setSelecting(!selecting); setSel([]); }} aria-label="Kolaj oluştur"><Icon name="collage" /></button>
        )}
      </div>
      <div className="segmented">
        {([['all', 'Tümü'], ['color', 'Renkli'], ['monochrome', 'Siyah Beyaz'], ['fav', 'Favoriler']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {selecting && (
        <div className="notice" style={{ marginTop: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <span>Kolaj için en fazla 9 resim seç ({sel.length})</span>
          <button className="btn primary small" disabled={!sel.length} onClick={collage}>Kolajı oluştur</button>
        </div>
      )}
      {shown.length === 0 && favUnfinished.length === 0 ? (
        <div className="empty">
          <Icon name="gallery" />
          <p>Tamamladığın boyamalar burada sergilenecek.</p>
          <button className="btn soft" onClick={() => go('')}>Boyamaya başla</button>
        </div>
      ) : (
        <div className="grid-cards section">
          {shown.map(({ t, p }) => {
            const on = sel.includes(t.id);
            return (
              <button key={t.id} className="tcard" onClick={() => {
                if (!selecting) return setView(t);
                setSel(on ? sel.filter((x) => x !== t.id) : sel.length < 9 ? [...sel, t.id] : sel);
              }}>
                <div className="thumb"><Thumb t={t} p={p} size={260} />
                  {selecting && <span className={'select-dot' + (on ? ' on' : '')}>{on ? '✓' : ''}</span>}
                  {favorites.includes(t.id) && <span className="fav"><Icon name="heart" filled /></span>}
                </div>
                <div className="meta"><b>{t.title}</b><span>{formatDate(p.completedAt!)}</span></div>
              </button>
            );
          })}
          {favUnfinished.map((t) => (
            <button key={t.id} className="tcard" onClick={() => go('boya/' + encodeURIComponent(t.id))}>
              <div className="thumb"><Thumb t={t} p={progress.get(t.id)} /></div>
              <div className="meta"><b>Devam ediyor</b><span>Favori</span></div>
            </button>
          ))}
        </div>
      )}
      {view && (
        <Viewer t={view} p={progress.get(view.id)!} fav={favorites.includes(view.id)} gray={settings.monoPreview === 'gray'}
          onFav={() => toggleFavorite(view.id)} onClose={() => setView(null)}
          onRepaint={async () => {
            if (!confirm('Bu boyamayı baştan boyamak ister misin? Galerideki tamamlanmış hâli silinecek.')) return;
            await deleteProgress(view.id);
            await refreshProgress();
            go('boya/' + encodeURIComponent(view.id));
          }} />
      )}
    </div>
  );
}

function Viewer({ t, p, fav, gray, onFav, onClose, onRepaint }: { t: Template; p: Progress; fav: boolean; gray: boolean; onFav(): void; onClose(): void; onRepaint(): void }) {
  const [url, setUrl] = useState<string>('');
  useEffect(() => {
    let u = '', alive = true;
    ensureTemplate(t).then((full) => canvasToBlob(renderFinalCanvas(full, p, 1400, gray && t.kind === 'monochrome'))).then((b) => { if (!alive) return; u = URL.createObjectURL(b); setUrl(u); }).catch(() => {});
    return () => { alive = false; if (u) URL.revokeObjectURL(u); };
  }, [t, p, gray]);
  const save = async () => shareOrDownload(await canvasToBlob(renderFinalCanvas(await ensureTemplate(t), p, 2400, gray && t.kind === 'monochrome')), `${slug(t.title)}.png`);
  return (
    <div className="viewer">
      <div className="topbar">
        <button className="icon-btn" onClick={onClose} aria-label="Kapat"><Icon name="close" /></button>
        <div className="title" style={{ textAlign: 'center' }}><h1 style={{ fontSize: '1.2rem' }}>{t.title}</h1></div>
        <button className={'icon-btn' + (fav ? ' on' : '')} onClick={onFav} aria-label="Favori"><Icon name="heart" filled={fav} /></button>
      </div>
      <div className="stage">{url && <img src={url} alt={t.title} />}</div>
      <div className="info">
        {collectionById(t.collection)?.private ? collectionById(t.collection)!.name : (categoryById(categoryOf(t) ?? '')?.name ?? collectionById(t.collection)?.name ?? 'Özel')} · {formatDate(p.completedAt!)} · {formatDuration(p.seconds)}
        {t.revealMessage && <p className="serif" style={{ fontStyle: 'italic', color: 'var(--ink)' }}>“{t.revealMessage}”</p>}
      </div>
      <div className="row" style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 12, flexWrap: 'wrap' }}>
        <button className="btn" onClick={save}><Icon name="download" /> Kaydet</button>
        <button className="btn soft" onClick={onRepaint}><Icon name="refresh" /> Yeniden boya</button>
      </div>
    </div>
  );
}
