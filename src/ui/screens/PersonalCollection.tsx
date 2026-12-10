/** v0.7.0 — Bize Özel koleksiyon görünümü: sıralı eserler, isteğe bağlı sırayla açılma, tamamlanma mesajı. */
import { useEffect, useState } from 'react';
import { templateById } from '../../content/registry';
import { collectionProgress, formatDay, itemUnlocked } from '../../core/personal';
import { markOpened } from '../../storage/db';
import { TemplateCard } from '../components/TemplateCard';
import { Bar, Empty, TopBar } from '../kit';
import { useApp } from '../store';

export function PersonalCollectionView({ id }: { id: string }) {
  const { pdata, progress, refreshPersonal } = useApp();
  const c = pdata.collections.find((x) => x.id === id);
  const isDone = (tid: string) => !!progress.get(tid)?.completedAt;
  const pr = c ? collectionProgress(c, isDone) : null;
  const [celebrate, setCelebrate] = useState(false);
  useEffect(() => {
    // Tamamlanma mesajı: kutlama yalnız ilk kez (çoklu sekmede de)
    if (c && pr?.complete) void markOpened('collections', c.id).then((first) => { if (first) { setCelebrate(true); void refreshPersonal(); } });
  }, [c?.id, pr?.complete]); // eslint-disable-line
  if (!c || !pr) return <div className="page"><TopBar title="Koleksiyon" backTo="surprizler" /><Empty icon="album" title="Bu koleksiyon bulunamadı" /></div>;
  return (
    <div className="page">
      <TopBar title={c.name} sub={`${c.date ? formatDay(c.date) + ' · ' : ''}${pr.done}/${pr.total} boyama`} backTo="surprizler" />
      {c.description ? <p className="muted pcol-desc">{c.description}</p> : null}
      <Bar thick label={c.name} pct={pr.total ? (pr.done / pr.total) * 100 : 0} />
      {pr.complete && c.completionMessage ? (
        <div className={'card pcol-done' + (celebrate ? ' celebrate' : '')} role="status">
          <span aria-hidden>♡</span>
          <p>{c.completionMessage}</p>
        </div>
      ) : null}
      <div className="grid-cards" style={{ marginTop: 14 }}>
        {c.items.map((tid, i) => {
          const t = templateById(tid);
          if (!t) return null; // silinmiş eser: koleksiyonda yer tutmaz
          return <TemplateCard key={tid} t={t} p={progress.get(tid)} index={i} locked={!itemUnlocked(c, i, isDone)} />;
        })}
      </div>
    </div>
  );
}
