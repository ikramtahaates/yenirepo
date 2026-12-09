import type { Progress, Template } from '../../core/types';
import { DIFFICULTY_LABEL } from '../../core/codec';
import { isLocked } from '../../content/registry';
import { go } from '../router';
import { useApp } from '../store';
import { Icon } from './Icon';
import { canGrayPreview, displayTitle, Thumb } from './Thumb';

export function TemplateCard({ t, p, index, wide, locked: seqLocked }: { t: Template; p?: Progress; index?: number; wide?: boolean; locked?: boolean }) {
  const { favorites, mysteryIds } = useApp();
  const locked = isLocked(t);
  const pct = p ? Math.floor((p.paintedCount / Math.max(1, p.total)) * 100) : 0;
  // v0.6.1: Anı Takvimi mini eserleri gizemsiz — gerçek ad ve soluk gri önizleme
  const mystery = mysteryIds.has(t.id) && !p?.completedAt;
  const gray = canGrayPreview(t) && !mysteryIds.has(t.id);
  const title = mystery ? (t.mysteryTitle ?? `Gizemli Resim${index !== undefined ? ' ' + (index + 1) : ''}`) : gray ? t.title : displayTitle(t, p, index);
  return (
    <button className={'tcard' + (wide ? ' wide' : '')} onClick={() => !locked && !seqLocked && go('boya/' + encodeURIComponent(t.id))} aria-label={seqLocked ? `${title}: önceki eser bitince açılır` : title} aria-disabled={seqLocked || undefined}>
      <div className="thumb">
        <Thumb t={t} p={p} gray={gray} hide={mystery} />
        {!gray && (!p || ((t.hidden || mystery) && !p.completedAt)) ? <span className="q" aria-hidden>?</span> : null}
        {seqLocked ? <div className="lock-overlay"><div><Icon name="lock" className="" /><div>Önceki eser bitince açılır</div></div></div> : null}
        {p?.completedAt ? <span className="badge">✓ Bitti</span> : null}
        {favorites.includes(t.id) ? <span className="fav"><Icon name="heart" filled /></span> : null}
        {locked ? (
          <div className="lock-overlay">
            <div>
              <Icon name="lock" className="" />
              <div>{new Date(t.unlockDate + 'T00:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })} tarihinde açılacak</div>
            </div>
          </div>
        ) : null}
      </div>
      <div className="meta">
        <b>{title}</b>
        <span>
          {(t.width * t.height).toLocaleString('tr-TR')} hücre · {t.palette.length} {t.kind === 'color' ? 'renk' : 'sembol'}
          {t.difficulty ? ` · ${DIFFICULTY_LABEL[t.difficulty]}` : ''}
        </span>
        {p && !p.completedAt ? <div className="bar"><i style={{ width: pct + '%' }} /></div> : null}
      </div>
    </button>
  );
}
