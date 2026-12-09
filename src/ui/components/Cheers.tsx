/**
 * v0.6.0 kutlama bildirimleri: yeni rozet ve ulaşılan haftalık hedef.
 * Boyamayı engellemez (dokunuşlar alttaki tuvale geçer), kendiliğinden kapanır, sırayla gösterilir.
 * Görünürlük animasyona değil zamanlayıcıya bağlıdır: "Hareketi Azalt" açıkken de okunur, yalnız
 * belirme hareketi kalkar.
 */
import { useEffect } from 'react';
import { BADGES, MEDAL_TIERS } from '../../core/journey';
import { monthName, themeOf } from '../../content/calendar';
import { Medal } from '../screens/Calendar';
import { useApp } from '../store';
import { BadgeMedal } from './BadgeMedal';

const GOAL_TEXT = { minutes: 'boyama süresi', cells: 'hücre', works: 'eser' } as const;

export function Cheers() {
  const { cheers, dismissCheer } = useApp();
  const first = cheers[0];
  useEffect(() => {
    if (!first) return;
    const t = window.setTimeout(() => dismissCheer(first.k), 4200);
    return () => clearTimeout(t);
  }, [first?.k]); // eslint-disable-line
  if (!first) return null;
  const badge = first.badges.length ? BADGES.find((b) => b.id === first.badges[0]) : undefined;
  const medal = first.medals?.[0];
  if (medal) {
    const t = MEDAL_TIERS.find((x) => x.tier === medal.tier)!;
    return (
      <div className="cheer" role="status" aria-live="polite" key={first.k}>
        <Medal tier={medal.tier} name={t.name} earned theme={themeOf(medal.month)} size={44} />
        <div><small>{monthName(medal.month)} madalyası</small><b>{t.name} · {themeOf(medal.month).ad}</b></div>
      </div>
    );
  }
  return (
    <div className="cheer" role="status" aria-live="polite" key={first.k}>
      {badge ? (
        <>
          <BadgeMedal b={badge} earned size={44} shine />
          <div>
            <small>Yeni rozet{first.badges.length > 1 ? ` · +${first.badges.length - 1} daha` : ''}</small>
            <b>{badge.name}</b>
          </div>
        </>
      ) : (
        <>
          <span className="cheer-goal" aria-hidden>◎</span>
          <div>
            <small>Haftalık hedef</small>
            <b>Bu haftanın {first.goals.map((g) => GOAL_TEXT[g]).join(' ve ')} hedefine ulaştın</b>
          </div>
        </>
      )}
    </div>
  );
}
