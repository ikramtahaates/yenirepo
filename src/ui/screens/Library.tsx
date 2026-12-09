/**
 * v0.8.0 boyama kütüphanesi: Keşfet (tümü), Renkli Dünya, Siyah Beyaz Dünya ve Mini Boyama Dünyası
 * aynı ekranı paylaşır. Üstte arama ve tek satır durum çipleri; kategori, tür ve zorluk alt panelde.
 * Filtreler ve kaydırma konumu ekranlar arasında korunur.
 */
import { useMemo, useState } from 'react';
import { CATEGORIES, categoryOf } from '../../content/categories';
import { allTemplates, MINI_CATEGORIES } from '../../content/registry';
import { pickMystery, statusOf } from '../../content/pick';
import { DIFFICULTY_LABEL } from '../../core/codec';
import type { Difficulty, Template } from '../../core/types';
import { Icon } from '../components/Icon';
import { TemplateCard } from '../components/TemplateCard';
import { cardTitle, isSealed } from '../components/Thumb';
import { go } from '../router';
import { useApp } from '../store';
import { Chips, Empty, SectionHead, Sheet, TopBar, useSticky } from '../kit';
import { art } from '../art';

export type Scope = 'all' | 'color' | 'monochrome' | 'mini';
type Status = 'all' | 'new' | 'progress' | 'done' | 'fav';
type Sort = 'rec' | 'easy' | 'hard' | 'name' | 'recent';
const STATUS_LABEL: Record<Status, string> = { all: 'Tümü', progress: 'Devam eden', fav: 'Favoriler', new: 'Başlanmamış', done: 'Biten' };
const SORT_LABEL: Record<Sort, string> = { rec: 'Önerilen', easy: 'Kolaydan zora', hard: 'Zordan kolaya', name: 'Ada göre', recent: 'Son boyanan' };
const LEVELS: Difficulty[] = ['cok-kolay', 'kolay', 'orta', 'zor', 'uzman', 'usta', 'ekstrem'];
const RANK = Object.fromEntries(LEVELS.map((l, i) => [l, i])) as Record<string, number>;
const fold = (s: string) => s.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');

const TITLES: Record<Scope, [string, string]> = {
  all: ['Keşfet', 'Bütün boyamalar'],
  color: ['Renkli Dünya', 'Sayılarla piksel boyama'],
  monochrome: ['Siyah Beyaz Dünya', 'Sembollerle mürekkep çizimi'],
  mini: ['Mini Boyama Dünyası', 'Küçük, sevimli, kısa sürede biter'],
};

function inScope(t: Template, s: Scope) {
  if (t.calendarDay) return false;
  if (s === 'mini') return !!t.miniCategory;
  if (t.miniCategory) return s === 'all';
  return s === 'all' || t.kind === s;
}

export function Library({ scope: initial, fixed }: { scope: Scope; fixed?: boolean }) {
  const { progress, favorites, customVersion, mysteryIds } = useApp();
  const key = fixed ? initial : 'kesfet';
  const [scope, setScope] = useSticky<Scope>(`lib:${key}:scope`, initial);
  const [status, setStatus] = useSticky<Status>(`lib:${key}:status`, 'all');
  const [cat, setCat] = useSticky<string>(`lib:${key}:cat`, 'all');
  const [kind, setKind] = useSticky<string>(`lib:${key}:kind`, 'all');
  const [level, setLevel] = useSticky<string>(`lib:${key}:level`, 'all');
  const [q, setQ] = useSticky<string>(`lib:${key}:q`, '');
  const [sort, setSort] = useSticky<Sort>(`lib:${key}:sort`, 'rec');
  const [sheet, setSheet] = useState(false);
  const isMini = scope === 'mini';
  const list = useMemo(() => allTemplates().filter((t) => inScope(t, scope)), [scope, customVersion]);
  const cats = isMini ? MINI_CATEGORIES : CATEGORIES.map((c) => ({ id: c.id, name: c.name }));
  const catOf = (t: Template) => (t.miniCategory ? `mini:${t.miniCategory}` : categoryOf(t) ?? '_');
  const shown = list.filter((t) => {
    const p = progress.get(t.id);
    if (status === 'fav' ? !favorites.includes(t.id) : status !== 'all' && statusOf(p) !== status) return false;
    if (cat !== 'all' && (isMini ? t.miniCategory : catOf(t)) !== cat) return false;
    if (kind !== 'all' && t.kind !== kind) return false;
    if (level !== 'all' && !isMini && t.difficulty !== level) return false;
    if (q.trim() && !fold(cardTitle(t, p, isSealed(t, mysteryIds))).includes(fold(q.trim()))) return false;
    return true;
  });

  // Gruplar: kategoriler (kapsamın sırasıyla), Mini kategorileri, Bize Özel
  const groupDefs: { id: string; name: string }[] = [
    ...(isMini ? [] : CATEGORIES.map((c) => ({ id: c.id, name: c.name }))),
    ...((scope === 'all' || isMini) ? MINI_CATEGORIES.map((c) => ({ id: `mini:${c.id}`, name: scope === 'all' ? `Mini · ${c.name}` : c.name })) : []),
    { id: '_', name: 'Bize Özel' },
  ];
  const groups = groupDefs.map((g) => ({ ...g, items: shown.filter((t) => catOf(t) === g.id) })).filter((g) => g.items.length);
  const rank = (t: Template) => RANK[t.difficulty ?? 'orta'] ?? 2;
  const nameOf = (t: Template) => cardTitle(t, progress.get(t.id), isSealed(t, mysteryIds));
  const cmp: Record<Sort, (a: Template, b: Template) => number> = {
    rec: (a, b) => rank(a) - rank(b),
    easy: (a, b) => rank(a) - rank(b) || a.width * a.height - b.width * b.height,
    hard: (a, b) => rank(b) - rank(a) || b.width * b.height - a.width * a.height,
    name: (a, b) => nameOf(a).localeCompare(nameOf(b), 'tr'),
    recent: (a, b) => (progress.get(b.id)?.updatedAt ?? 0) - (progress.get(a.id)?.updatedAt ?? 0) || rank(a) - rank(b),
  };
  for (const g of groups) g.items.sort(cmp[sort]);
  const filtering = status !== 'all' || cat !== 'all' || kind !== 'all' || level !== 'all' || !!q.trim();
  const sheetCount = (status !== 'all' ? 1 : 0) + (sort !== 'rec' ? 1 : 0) + (fixed && !isMini ? 0 : cat !== 'all' ? 1 : 0) + (kind !== 'all' ? 1 : 0) + (level !== 'all' ? 1 : 0);
  const catName = (id: string) => cats.find((c) => c.id === id)?.name ?? (id === '_' ? 'Bize Özel' : id);
  // Satırda görünen etkin filtreler (dokununca kaldırılır)
  const active: [string, () => void][] = [
    ...(status !== 'all' ? [[STATUS_LABEL[status], () => setStatus('all')] as [string, () => void]] : []),
    ...(!fixed && cat !== 'all' ? [[catName(cat), () => setCat('all')] as [string, () => void]] : []),
    ...(kind !== 'all' ? [[kind === 'color' ? 'Renkli' : 'Siyah-beyaz', () => setKind('all')] as [string, () => void]] : []),
    ...(level !== 'all' ? [[DIFFICULTY_LABEL[level], () => setLevel('all')] as [string, () => void]] : []),
    ...(sort !== 'rec' ? [[SORT_LABEL[sort], () => setSort('rec')] as [string, () => void]] : []),
  ];
  // Keşfet ana görünümü: her kategoriden ilk eserler + "Tümü"
  const preview = scope === 'all' && !filtering;
  const done = list.filter((t) => progress.get(t.id)?.completedAt).length;
  const random = () => {
    const t = pickMystery(shown.length ? shown : list, progress);
    if (t) go('boya/' + encodeURIComponent(t.id));
  };
  const [title, sub] = TITLES[fixed ? initial : 'all'];
  const reset = () => { setStatus('all'); setSort('rec'); setCat('all'); setKind('all'); setLevel('all'); setQ(''); };

  return (
    <div className="page library">
      <TopBar large={!fixed} title={title} sub={fixed ? `${sub} · ${done}/${list.length} tamamlandı` : undefined} backTo={fixed ? 'kesfet' : undefined}
        actions={<button className="icon-btn" onClick={random} aria-label="Rastgele eser"><Icon name="shuffle" /></button>} />

      <div className="lib-tools">
        <label className="searchbar">
          <Icon name="search" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Eser ara" aria-label="Eser ara" enterKeyHint="search" />
          {q ? <button className="icon-btn" onClick={() => setQ('')} aria-label="Aramayı temizle"><Icon name="close" /></button> : null}
        </label>
        <div className="lib-row">
          <div className="chips" role="radiogroup" aria-label={fixed ? 'Kategori' : 'Tür'}>
            {(fixed
              ? ([['all', 'Tümü'], ...cats.map((c) => [c.id, c.name]), ...(!isMini && list.some((t) => catOf(t) === '_') ? [['_', 'Bize Özel']] : [])] as [string, string][]).map(([k, l]) => (
                <button key={k} className={'chip' + (cat === k ? ' on' : '')} role="radio" aria-checked={cat === k} onClick={() => setCat(k)}>{l}</button>
              ))
              : ([['all', 'Tümü'], ['color', 'Renkli'], ['monochrome', 'Siyah-Beyaz'], ['mini', 'Mini']] as [Scope, string][]).map(([k, l]) => (
                <button key={k} className={'chip' + (scope === k ? ' on' : '')} role="radio" aria-checked={scope === k} onClick={() => { setScope(k); setCat('all'); setKind('all'); setLevel('all'); }}>{l}</button>
              )))}
            {active.map(([l, clear]) => (
              <button key={'x' + l} className="chip active-filter" onClick={clear} aria-label={`${l} filtresini kaldır`}>{l}<Icon name="close" /></button>
            ))}
          </div>
          <button className={'icon-btn filter-btn' + (sheetCount ? ' on' : '')} onClick={() => setSheet(true)} aria-label={`Filtreler${sheetCount ? ` (${sheetCount} etkin)` : ''}`}>
            <Icon name="filter" />{sheetCount ? <span className="count">{sheetCount}</span> : null}
          </button>
        </div>
      </div>

      {groups.length === 0 && (
        <Empty art={art.kitty()} title="Bu seçime uyan boyama yok" text={status === 'fav' ? 'Beğendiğin eserlerde kalbe dokun; burada toplanır.' : status === 'progress' ? 'Başladığın eserler burada görünür.' : 'Filtreleri değiştirmeyi dene.'}
          action={filtering ? <button className="btn soft" onClick={reset}>Filtreleri temizle</button> : undefined} />
      )}
      {filtering && groups.length > 0 && <p className="result-note">{shown.length} eser</p>}

      {groups.map(({ id, name, items }) => {
        const cut = preview && items.length > 6 ? items.slice(0, 6) : items;
        return (
          <section className="section lazy-section" key={id}>
            <SectionHead title={name} more={cut.length < items.length ? `Tümü (${items.length})` : undefined}
              onMore={() => { if (id.startsWith('mini:')) { go('mini'); } else setCat(id); }}
              aside={<span className="muted tiny">{items.length}</span>} />
            <div className={'grid-cards' + (id.startsWith('mini:') ? ' dense' : '')}>
              {cut.map((t) => <TemplateCard key={t.id} t={t} p={progress.get(t.id)} />)}
            </div>
          </section>
        );
      })}

      <Sheet open={sheet} onClose={() => setSheet(false)} title="Filtrele ve sırala">
        <div className="sheet-sec">
          <b>Durum</b>
          <Chips wrap label="Durum" value={status} onChange={setStatus} options={(['all', 'progress', 'fav', 'new', 'done'] as Status[]).map((k) => [k, STATUS_LABEL[k]] as [Status, string])} />
        </div>
        <div className="sheet-sec">
          <b>Sırala</b>
          <Chips wrap label="Sırala" value={sort} onChange={setSort} options={(['rec', 'easy', 'hard', 'name', 'recent'] as Sort[]).map((k) => [k, SORT_LABEL[k]] as [Sort, string])} />
        </div>
        {!fixed && (
        <div className="sheet-sec">
          <b>Kategori</b>
          <Chips wrap label="Kategori" value={cat} onChange={setCat} options={[['all', 'Tümü'], ...cats.map((c) => [c.id, c.name] as [string, string]), ...(!isMini && list.some((t) => catOf(t) === '_') ? [['_', 'Bize Özel'] as [string, string]] : [])]} />
        </div>
        )}
        {(isMini || scope === 'all') && (
          <div className="sheet-sec">
            <b>Tür</b>
            <Chips wrap label="Renk türü" value={kind} onChange={setKind} options={[['all', 'Renkli ve siyah-beyaz'], ['color', 'Renkli'], ['monochrome', 'Siyah-beyaz']]} />
          </div>
        )}
        {!isMini && (
          <div className="sheet-sec">
            <b>Zorluk</b>
            <Chips wrap label="Zorluk" value={level} onChange={setLevel} options={[['all', 'Tümü'], ...LEVELS.map((l) => [l, DIFFICULTY_LABEL[l]] as [string, string])]} />
          </div>
        )}
        <div className="sheet-actions">
          <button className="btn soft" onClick={() => { setStatus('all'); setSort('rec'); setCat('all'); setKind('all'); setLevel('all'); }}>Temizle</button>
          <button className="btn primary" onClick={() => setSheet(false)}>{shown.length} eseri göster</button>
        </div>
      </Sheet>
    </div>
  );
}
