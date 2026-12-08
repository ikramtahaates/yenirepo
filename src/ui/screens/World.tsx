import { useMemo, useState } from 'react';
import { COLLECTIONS } from '../../content/collections';
import { templatesOf } from '../../content/registry';
import type { GameKind } from '../../core/types';
import { Icon } from '../components/Icon';
import { TemplateCard } from '../components/TemplateCard';
import { back, go } from '../router';
import { useApp } from '../store';

type Filter = 'all' | 'progress' | 'done' | 'fav';

export function World({ kind }: { kind: GameKind }) {
  const { progress, favorites, customVersion } = useApp();
  const [filter, setFilter] = useState<Filter>('all');
  const list = useMemo(() => templatesOf(kind), [kind, customVersion]);
  const shown = list.filter((t) => {
    const p = progress.get(t.id);
    if (filter === 'progress') return p && !p.completedAt && p.paintedCount > 0;
    if (filter === 'done') return !!p?.completedAt;
    if (filter === 'fav') return favorites.includes(t.id);
    return true;
  });
  const cols = COLLECTIONS.filter((c) => c.kind === kind);
  const known = new Set(cols.map((c) => c.id));
  const groups = [
    ...cols.map((c) => ({ c, items: shown.filter((t) => t.collection === c.id) })),
    { c: { id: '_', name: 'Diğer', description: '' }, items: shown.filter((t) => !known.has(t.collection)) },
  ].filter((g) => g.items.length);
  const isColor = kind === 'color';
  let mysteryIndex = 0;

  return (
    <div className="page">
      <div className="topbar">
        <button className="icon-btn" onClick={() => back()} aria-label="Geri"><Icon name="back" /></button>
        <div className="title">
          <h1>{isColor ? 'Renkli Dünya' : 'Siyah Beyaz Dünya'}</h1>
          <div className="sub">{isColor ? 'Sayılarla piksel boyama' : 'Sembollerle mürekkep çizimi'}</div>
        </div>
        <button className="icon-btn" onClick={() => go('atolye')} aria-label="Fotoğraftan yeni boyama"><Icon name="plus" /></button>
      </div>

      <div className="segmented" role="tablist">
        {([['all', 'Tümü'], ['progress', 'Devam eden'], ['done', 'Biten'], ['fav', 'Favoriler']] as [Filter, string][]).map(([k, l]) => (
          <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)} role="tab" aria-selected={filter === k}>{l}</button>
        ))}
      </div>

      {groups.length === 0 && (
        <div className="empty"><Icon name="sparkle" /><p>Burada henüz bir şey yok.</p></div>
      )}
      {groups.map(({ c, items }) => (
        <section className="section" key={c.id}>
          <div className="section-head"><h2>{c.name}</h2><span className="muted tiny">{items.length} boyama</span></div>
          <div className="grid-cards">
            {items.map((t) => <TemplateCard key={t.id} t={t} p={progress.get(t.id)} index={mysteryIndex++} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
