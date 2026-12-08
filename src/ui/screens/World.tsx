import { useMemo, useState } from 'react';
import { CATEGORIES, categoryOf } from '../../content/categories';
import { collectionById } from '../../content/collections';
import { templatesOf } from '../../content/registry';
import { pickMystery, statusOf } from '../../content/pick';
import { DIFFICULTY_LABEL } from '../../core/codec';
import type { Difficulty, GameKind, Template } from '../../core/types';
import { Icon } from '../components/Icon';
import { TemplateCard } from '../components/TemplateCard';
import { back, go } from '../router';
import { useApp } from '../store';

type Status = 'all' | 'new' | 'progress' | 'done' | 'fav';
const LEVELS: Difficulty[] = ['cok-kolay', 'kolay', 'orta', 'zor', 'uzman', 'usta', 'ekstrem'];
const LEVEL_RANK = Object.fromEntries(LEVELS.map((l, i) => [l, i])) as Record<string, number>;

export function World({ kind }: { kind: GameKind }) {
  const { progress, favorites, customVersion } = useApp();
  const [status, setStatus] = useState<Status>('all');
  const [cat, setCat] = useState<string>('all');
  const [level, setLevel] = useState<string>('all');
  const list = useMemo(() => templatesOf(kind), [kind, customVersion]);

  const shown = list.filter((t) => {
    const s = statusOf(progress.get(t.id));
    if (status === 'fav' ? !favorites.includes(t.id) : status !== 'all' && s !== status) return false;
    if (cat !== 'all' && (categoryOf(t) ?? '_') !== cat) return false;
    if (level !== 'all' && t.difficulty !== level) return false;
    return true;
  });

  // Gruplar: beş kategori, ardından kişisel (Bize Özel) koleksiyonlar ve diğerleri
  const groups: { id: string; name: string; items: Template[] }[] = CATEGORIES.map((c) => ({ id: c.id, name: c.name, items: [] as Template[] }));
  const extra = new Map<string, { id: string; name: string; items: Template[] }>();
  for (const t of shown) {
    const c = categoryOf(t);
    const g = c ? groups.find((x) => x.id === c) : undefined;
    if (g) { g.items.push(t); continue; }
    const col = collectionById(t.collection);
    const key = col?.private ? t.collection : '_';
    if (!extra.has(key)) extra.set(key, { id: key, name: col?.private ? col.name : 'Diğer', items: [] });
    extra.get(key)!.items.push(t);
  }
  const all = [...groups, ...extra.values()].filter((g) => g.items.length);
  for (const g of all) g.items.sort((a, b) => (LEVEL_RANK[a.difficulty ?? 'orta'] ?? 2) - (LEVEL_RANK[b.difficulty ?? 'orta'] ?? 2));
  const hasPersonal = [...list].some((t) => !categoryOf(t));

  const isColor = kind === 'color';
  const random = () => {
    const t = pickMystery(shown.length ? shown : list, progress);
    if (t) go('boya/' + encodeURIComponent(t.id));
  };
  let mysteryIndex = 0;

  return (
    <div className="page">
      <div className="topbar">
        <button className="icon-btn" onClick={() => back()} aria-label="Geri"><Icon name="back" /></button>
        <div className="title">
          <h1>{isColor ? 'Renkli Dünya' : 'Siyah Beyaz Dünya'}</h1>
          <div className="sub">{isColor ? 'Sayılarla piksel boyama' : 'Sembollerle mürekkep çizimi'} · {list.length} eser</div>
        </div>
        <button className="icon-btn" onClick={random} aria-label="Rastgele gizemli eser"><Icon name="sparkle" /></button>
        <button className="icon-btn" onClick={() => go('atolye')} aria-label="Fotoğraftan yeni boyama"><Icon name="plus" /></button>
      </div>

      <div className="filters">
        <div className="segmented scroll" role="tablist" aria-label="Durum">
          {([['all', 'Tümü'], ['new', 'Başlanmamış'], ['progress', 'Devam eden'], ['done', 'Biten'], ['fav', 'Favoriler']] as [Status, string][]).map(([k, l]) => (
            <button key={k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)} role="tab" aria-selected={status === k}>{l}</button>
          ))}
        </div>
        <div className="filter-row">
          <select className="mini-select" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Kategori">
            <option value="all">Tüm kategoriler</option>
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            {hasPersonal ? <option value="_">Bize Özel ve diğer</option> : null}
          </select>
          <select className="mini-select" value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Zorluk">
            <option value="all">Tüm seviyeler</option>
            {LEVELS.map((l) => <option key={l} value={l}>{DIFFICULTY_LABEL[l]}</option>)}
          </select>
        </div>
      </div>

      {all.length === 0 && (
        <div className="empty"><Icon name="sparkle" /><p>Bu seçime uyan boyama yok.</p></div>
      )}
      {all.map(({ id, name, items }) => (
        <section className="section lazy-section" key={id}>
          <div className="section-head"><h2>{name}</h2><span className="muted tiny">{items.length} boyama</span></div>
          <div className="grid-cards">
            {items.map((t) => <TemplateCard key={t.id} t={t} p={progress.get(t.id)} index={mysteryIndex++} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
