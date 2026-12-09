/** v0.7.0 — Mini Boyama Dünyası: 100 küçük, kısa sürede biten eser (ana koleksiyondan ve takvimden ayrı). */
import { useMemo, useState } from 'react';
import { MINI_CATEGORIES, MINI_TEMPLATES } from '../../content/registry';
import { pickMystery, statusOf } from '../../content/pick';
import type { GameKind, Template } from '../../core/types';
import { Icon } from '../components/Icon';
import { TemplateCard } from '../components/TemplateCard';
import { back, go } from '../router';
import { useApp } from '../store';

type Status = 'all' | 'new' | 'progress' | 'done' | 'fav';

export function Mini() {
  const { progress, favorites } = useApp();
  const [status, setStatus] = useState<Status>('all');
  const [cat, setCat] = useState('all');
  const [kind, setKind] = useState<'all' | GameKind>('all');
  const list = MINI_TEMPLATES;
  const done = useMemo(() => list.filter((t) => progress.get(t.id)?.completedAt).length, [list, progress]);

  const shown = list.filter((t) => {
    const s = statusOf(progress.get(t.id));
    if (status === 'fav' ? !favorites.includes(t.id) : status !== 'all' && s !== status) return false;
    if (cat !== 'all' && t.miniCategory !== cat) return false;
    if (kind !== 'all' && t.kind !== kind) return false;
    return true;
  });
  const groups = MINI_CATEGORIES.map((c) => ({ ...c, items: shown.filter((t) => t.miniCategory === c.id) })).filter((g) => g.items.length);
  const random = () => {
    const t = pickMystery(shown.length ? shown : list, progress);
    if (t) go('boya/' + encodeURIComponent(t.id));
  };

  return (
    <div className="page">
      <div className="topbar">
        <button className="icon-btn" onClick={() => back()} aria-label="Geri"><Icon name="back" /></button>
        <div className="title">
          <h1>Mini Boyama Dünyası</h1>
          <div className="sub">Küçük, sevimli, kısa sürede biten · {done}/{list.length}</div>
        </div>
        <button className="icon-btn" onClick={random} aria-label="Rastgele mini eser"><Icon name="sparkle" /></button>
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
            {MINI_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select className="mini-select" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} aria-label="Tür">
            <option value="all">Renkli ve siyah-beyaz</option>
            <option value="color">Renkli</option>
            <option value="monochrome">Siyah-beyaz</option>
          </select>
        </div>
      </div>

      {groups.length === 0 && <div className="empty"><Icon name="sparkle" /><p>Bu seçime uyan mini boyama yok.</p></div>}
      {groups.map((g) => (
        <section className="section lazy-section" key={g.id}>
          <div className="section-head"><h2>{g.name}</h2><span className="muted tiny">{g.items.length} boyama</span></div>
          <div className="grid-cards mini-grid">
            {g.items.map((t: Template) => <TemplateCard key={t.id} t={t} p={progress.get(t.id)} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
