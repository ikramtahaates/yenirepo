/** v0.6.1 — Anı Takvimi: bugünün eseri, ayın günlük eserleri, önceki aylar ve aylık madalyalar. */
import { useEffect, useMemo, useState } from 'react';
import { assignmentFor, CAL_START, daysIn, hasManifest, monthAssignments, monthName, monthOf, monthsBetween, themeOf } from '../../content/calendar';
import { collectionTemplates, templateById } from '../../content/registry';
import { dayKey, MEDAL_TIERS, monthDone, type Journey, type MedalTier } from '../../core/journey';
import type { Progress, Template } from '../../core/types';
import { calendarAssign, getJourney } from '../../storage/db';
import { Icon } from '../components/Icon';
import { canGrayPreview, displayTitle, Thumb } from '../components/Thumb';
import { back, go } from '../router';
import { useApp } from '../store';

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
  if (!assign || !j) return <div className="page" />;

  const todayT = assign[today] ? templateById(assign[today]) : undefined;
  const prev = months.filter((m) => m !== cur).reverse();
  return (
    <div className="page calendar">
      <div className="topbar">
        <button className="icon-btn" onClick={() => back()} aria-label="Geri"><Icon name="back" /></button>
        <div className="title"><h1>Anı Takvimi</h1><div className="sub">Her gün küçük bir boyama</div></div>
      </div>

      <MonthBlock month={cur} today={today} assign={assign} j={j} progress={progress} hero={todayT} open />

      {prev.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>Önceki aylar</h2></div>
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
      <span className="deco" aria-hidden>{th.simge} {th.simge} {th.simge}</span>
      <div className="mh-title">
        <b>{monthName(month)}</b>
        <span>{th.ad}</span>
      </div>
      <div className="mh-prog">
        <div className="bar"><i style={{ width: `${(done / total) * 100}%`, background: th.vurgu }} /></div>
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
  const p = hero ? progress.get(hero.id) : undefined;
  return (
    <section className="month-block">
      <MonthHeader month={month} assign={assign} j={j} />
      {!hasManifest(month) && <p className="muted tiny cal-note">Bu ayın kendi koleksiyonu henüz hazırlanmadı; günlük eserler 100 eserlik koleksiyondan seçiliyor.</p>}
      {hero && open && (
        <button className="today-card" onClick={() => go('boya/' + encodeURIComponent(hero.id))}>
          <div className="thumb">
            <Thumb t={hero} p={p} gray={canGrayPreview(hero)} />
            {!p && !canGrayPreview(hero) ? <span className="q" aria-hidden>?</span> : null}
            {p?.completedAt ? <span className="badge">✓ Bitti</span> : null}
          </div>
          <div className="meta">
            <small>Bugün · {new Date(today + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}</small>
            <b>{calTitle(hero, p)}</b>
            {p && !p.completedAt ? <div className="bar"><i style={{ width: `${Math.floor((p.paintedCount / Math.max(1, p.total)) * 100)}%` }} /></div> : <span className="muted tiny">{p?.completedAt ? 'Tamamlandı ♡' : 'Boyamaya başla'}</span>}
          </div>
        </button>
      )}
      <DayGrid month={month} today={today} assign={assign} progress={progress} />
    </section>
  );
}

/** Takvim eserinin adı: gizemsiz mini eserlerde gerçek ad; koleksiyon eserlerinde gizemli ad. */
function calTitle(t: Template, p?: Progress) {
  return canGrayPreview(t) ? t.title : displayTitle(t, p);
}

function DayGrid({ month, today, assign, progress }: { month: string; today: string; assign: Record<string, string>; progress: Map<string, Progress> }) {
  const th = themeOf(month);
  return (
    <div className="day-grid">
      {Array.from({ length: daysIn(month) }, (_, i) => {
        const day = `${month}-${String(i + 1).padStart(2, '0')}`;
        if (day > today) return (
          <div key={day} className="day future" aria-label={`${i + 1}. gün: sürpriz`}>
            <span className="dnum">{i + 1}</span>
            <span className="surprise" aria-hidden>{th.simge}</span>
          </div>
        );
        const t = assign[day] ? templateById(assign[day]) : undefined;
        if (!t) return <div key={day} className="day future"><span className="dnum">{i + 1}</span></div>;
        const p = progress.get(t.id);
        const pct = p ? Math.floor((p.paintedCount / Math.max(1, p.total)) * 100) : 0;
        const gray = canGrayPreview(t);
        return (
          <button key={day} className={'day' + (day === today ? ' today' : '') + (p?.completedAt ? ' done' : p ? ' started' : '')}
            onClick={() => go('boya/' + encodeURIComponent(t.id))} aria-label={`${i + 1}. gün: ${calTitle(t, p)}${p?.completedAt ? ', tamamlandı' : p ? `, %${pct}` : ''}`}>
            <div className="thumb">
              <Thumb t={t} p={p} size={96} gray={gray} />
              {!p && !gray ? <span className="q" aria-hidden>?</span> : null}
            </div>
            <span className="dnum">{i + 1}</span>
            {p?.completedAt ? <span className="tick" aria-hidden>✓</span> : null}
            {p && !p.completedAt ? <div className="bar"><i style={{ width: pct + '%' }} /></div> : null}
          </button>
        );
      })}
    </div>
  );
}
