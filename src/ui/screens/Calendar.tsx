/** v0.8.0 Anı Takvimi: ayın piksel motifli başlığı, bugünün kartı, gün kartları, madalyalar, önceki aylar. */
import { useEffect, useMemo, useState } from 'react';
import { assignmentFor, CAL_START, daysIn, hasManifest, monthAssignments, monthName, monthOf, monthsBetween, themeOf } from '../../content/calendar';
import { collectionTemplates, templateById } from '../../content/registry';
import { dayKey, MEDAL_TIERS, monthDone, type Journey, type MedalTier } from '../../core/journey';
import type { Progress, Template } from '../../core/types';
import { calendarAssign, getJourney } from '../../storage/db';
import { Icon } from '../components/Icon';
import { cardTitle, isSealed, Thumb } from '../components/Thumb';
import { go } from '../router';
import { useApp } from '../store';
import { art } from '../art';
import { Bar, Loading, SectionHead, TopBar } from '../kit';

const MEDAL_LOOK: Record<MedalTier, [string, string, string]> = {
  bronz: ['#f3d2b8', '#c98b5c', '7'], gumus: ['#f1f3f7', '#b7bfcc', '15'], altin: ['#fff0b8', '#e5b33c', '25'], ozel: ['', '', '★'],
};

export function Calendar() {
  const { progress, cheers } = useApp();
  const today = dayKey();
  const cur = monthOf(today);
  const months = useMemo(() => monthsBetween(CAL_START, cur), [cur]);
  const [assign, setAssign] = useState<Record<string, string> | null>(null);
  const [j, setJ] = useState<Journey | null>(null);
  useEffect(() => {
    // Bugüne kadarki günlere eser atanır ve kaydedilir (önceden atanmışlar değişmez)
    const days = months.flatMap((m) => Array.from({ length: daysIn(m) }, (_, i) => `${m}-${String(i + 1).padStart(2, '0')}`)).filter((d) => d <= today);
    void calendarAssign(days, (d) => assignmentFor(d, {}, collectionTemplates())).then(setAssign);
  }, [today, months]);
  useEffect(() => { void getJourney().then(setJ); }, [progress, cheers.length]);
  if (!assign || !j) return <div className="page"><Loading /></div>;

  const todayT = assign[today] ? templateById(assign[today]) : undefined;
  const prev = months.filter((m) => m !== cur).reverse();
  return (
    <div className="page calendar">
      <TopBar title="Anı Takvimi" sub="Her gün küçük bir boyama" backTo="" />

      <MonthBlock month={cur} today={today} assign={assign} j={j} progress={progress} hero={todayT} open />

      {prev.length > 0 && (
        <section className="section">
          <SectionHead title="Önceki aylar" />
          {prev.map((m) => (
            <details key={m} className="month-fold">
              <summary><MonthHeader month={m} assign={assign} j={j} compact /></summary>
              <div className="fold-body"><DayGrid month={m} today={today} assign={assign} progress={progress} /></div>
            </details>
          ))}
        </section>
      )}
    </div>
  );
}

function MonthHeader({ month, assign, j, compact }: { month: string; assign: Record<string, string>; j: Journey; compact?: boolean }) {
  const th = themeOf(month);
  const ids = monthAssignments(month, assign, collectionTemplates()).map((x) => x.id);
  const total = daysIn(month), done = monthDone(j, ids);
  return (
    <div className={'month-head' + (compact ? ' compact' : '')} style={{ background: `linear-gradient(135deg, ${th.renk[0]}, ${th.renk[1]})`, ['--theme' as string]: th.vurgu }}>
      <img className="mh-art" src={art.motif(th.ay, th.vurgu)} alt="" />
      <div className="mh-title">
        <b>{monthName(month)}</b>
        <span>{th.ad}</span>
      </div>
      <div className="mh-prog">
        <div className="bar"><i style={{ ['--p' as string]: `${(done / total) * 100}%`, background: th.vurgu }} /></div>
        <small>{done}/{total} gün</small>
      </div>
      <div className="medals" aria-label="Aylık madalyalar">
        {MEDAL_TIERS.map((t) => <Medal key={t.tier} tier={t.tier} name={t.name} earned={!!j.medals?.[month]?.[t.tier]} theme={th} />)}
      </div>
    </div>
  );
}

export function Medal({ tier, name, earned, theme, size = 30 }: { tier: MedalTier; name: string; earned: boolean; theme: { vurgu: string; simge: string; renk: [string, string] }; size?: number }) {
  const [a, b, label] = MEDAL_LOOK[tier];
  const bg = tier === 'ozel' ? `linear-gradient(145deg, ${theme.renk[1]}, ${theme.vurgu})` : `linear-gradient(145deg, ${a}, ${b})`;
  return (
    <span className={'medal-slot' + (earned ? ' earned' : '')} style={{ width: size, height: size, ...(earned ? { background: bg } : {}) }}
      title={`${name}${earned ? ' · kazanıldı' : ''}`} aria-label={`${name} madalya${earned ? ', kazanıldı' : ', henüz değil'}`}>
      {tier === 'ozel' ? theme.simge : label}
    </span>
  );
}

function MonthBlock({ month, today, assign, j, progress, hero, open }: { month: string; today: string; assign: Record<string, string>; j: Journey; progress: Map<string, Progress>; hero?: Template; open?: boolean }) {
  const { mysteryIds } = useApp();
  const p = hero ? progress.get(hero.id) : undefined;
  const sealed = hero ? isSealed(hero, mysteryIds) : false;
  return (
    <section className="month-block" style={{ ['--theme' as string]: themeOf(month).vurgu }}>
      <MonthHeader month={month} assign={assign} j={j} />
      {!hasManifest(month) && <p className="cal-note"><Icon name="info" />Bu ayın kendi koleksiyonu henüz hazırlanmadı; günlük eserler 100 eserlik koleksiyondan seçiliyor.</p>}
      {hero && open && (
        <button className="today-card" onClick={() => go('boya/' + encodeURIComponent(hero.id))}>
          <div className="thumb">
            <Thumb t={hero} p={p} sealed={sealed} />
          </div>
          <div className="meta">
            <small>Bugün · {new Date(today + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}</small>
            <b>{cardTitle(hero, p, sealed)}</b>
            {p && !p.completedAt ? <Bar pct={Math.floor((p.paintedCount / Math.max(1, p.total)) * 100)} /> : <span className="muted small">{p?.completedAt ? 'Tamamlandı ♡' : 'Boyamaya başla'}</span>}
          </div>
        </button>
      )}
      <DayGrid month={month} today={today} assign={assign} progress={progress} />
    </section>
  );
}

function DayGrid({ month, today, assign, progress }: { month: string; today: string; assign: Record<string, string>; progress: Map<string, Progress> }) {
  const th = themeOf(month);
  const { mysteryIds } = useApp();
  return (
    <div className="day-grid">
      {Array.from({ length: daysIn(month) }, (_, i) => {
        const day = `${month}-${String(i + 1).padStart(2, '0')}`;
        if (day > today) return (
          <div key={day} className="day future" aria-label={`${i + 1}. gün: sürpriz`}>
            <span className="dnum">{i + 1}</span>
            <img className="surprise" src={art.motif(th.ay, th.vurgu)} alt="" />
          </div>
        );
        const t = assign[day] ? templateById(assign[day]) : undefined;
        if (!t) return <div key={day} className="day future"><span className="dnum">{i + 1}</span></div>;
        const p = progress.get(t.id);
        const pct = p ? Math.floor((p.paintedCount / Math.max(1, p.total)) * 100) : 0;
        const sealed = isSealed(t, mysteryIds);
        const title = cardTitle(t, p, sealed);
        return (
          <button key={day} className={'day' + (day === today ? ' today' : '') + (p?.completedAt ? ' done' : p ? ' started' : '')}
            onClick={() => go('boya/' + encodeURIComponent(t.id))} aria-label={`${i + 1}. gün: ${title}${p?.completedAt ? ', tamamlandı' : p ? `, %${pct}` : ''}`}>
            <div className="thumb">
              <Thumb t={t} p={p} sealed={sealed} />
            </div>
            <span className="dnum">{i + 1}</span>
            {p?.completedAt ? <span className="tick" aria-hidden><Icon name="check" /></span> : null}
            {p && !p.completedAt ? <div className="bar"><i style={{ ['--p' as string]: pct + '%' }} /></div> : null}
          </button>
        );
      })}
    </div>
  );
}
