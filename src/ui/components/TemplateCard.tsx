/**
 * v0.8.0 eser kartı: büyük önizleme ve yalnız ad (teknik bilgi yok). Devam eden eserde ince ilerleme
 * çizgisi; bitende küçük onay; gizemli eserde mühürlü kart ve gizemli ad.
 */
import type { Progress, Template } from '../../core/types';
import { isLocked } from '../../content/registry';
import { go } from '../router';
import { useApp } from '../store';
import { Bar } from '../kit';
import { Icon } from './Icon';
import { cardTitle, isSealed, Thumb } from './Thumb';

export function TemplateCard({ t, p, wide, locked: seqLocked }: { t: Template; p?: Progress; index?: number; wide?: boolean; locked?: boolean }) {
  const { favorites, mysteryIds } = useApp();
  const locked = isLocked(t);
  const sealed = isSealed(t, mysteryIds) && !p?.completedAt;
  const done = !!p?.completedAt;
  const pct = p ? Math.floor((p.paintedCount / Math.max(1, p.total)) * 100) : 0;
  const title = cardTitle(t, p, sealed);
  const small = !!(t.miniCategory || t.calendarDay);
  const label = `${title}${done ? ', tamamlandı' : p && p.paintedCount ? `, yüzde ${pct}` : ''}${seqLocked ? ': önceki eser bitince açılır' : ''}`;
  return (
    <button className={'tcard' + (wide ? ' wide' : '') + (sealed ? ' sealed' : '')} onClick={() => !locked && !seqLocked && go('boya/' + encodeURIComponent(t.id))} aria-label={label} aria-disabled={seqLocked || locked || undefined}>
      <div className={'thumb' + (small ? ' mini' : '')}>
        <Thumb t={t} p={p} sealed={sealed} />
        {done ? <span className="badge" title="Tamamlandı"><Icon name="check" /></span> : null}
        {favorites.includes(t.id) ? <span className="fav"><Icon name="heart" filled /></span> : null}
        {seqLocked ? <div className="lock-overlay"><div><Icon name="lock" />Önceki eser bitince açılır</div></div> : null}
        {locked ? (
          <div className="lock-overlay"><div><Icon name="lock" />{new Date(t.unlockDate + 'T00:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })} tarihinde açılacak</div></div>
        ) : null}
      </div>
      <div className="meta">
        <b>{title}</b>
        {p && !done && p.paintedCount > 0 ? <Bar label={`${title} ilerlemesi`} pct={pct} /> : null}
      </div>
    </button>
  );
}
