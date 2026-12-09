/** v0.6.0 — Yolculuğum: istatistikler, seri, haftalık hedefler ve rozetler tek ekranda. */
import { useEffect, useMemo, useState } from 'react';
import { BADGES, dayKey, summarize, type Goals, type Journey as J } from '../../core/journey';
import { CATEGORIES } from '../../content/categories';
import { allTemplates, MINI_TEMPLATES } from '../../content/registry';
import { categoryOf } from '../../content/categories';
import { DIFFICULTY_LABEL } from '../../core/codec';
import { getJourney, setGoals } from '../../storage/db';
import { BadgeMedal } from '../components/BadgeMedal';
import { Icon } from '../components/Icon';
import { back, go } from '../router';
import { Medal } from './Calendar';
import { CAL_START, monthName, monthsBetween, themeOf, monthOf } from '../../content/calendar';
import { MEDAL_TIERS } from '../../core/journey';
import { useApp } from '../store';

const LEVELS = ['cok-kolay', 'kolay', 'orta', 'zor', 'uzman', 'usta', 'ekstrem'];
const fmtInt = (n: number) => Math.round(n).toLocaleString('tr-TR');
function fmtTime(sec: number) {
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m} dk`;
  return `${Math.floor(m / 60)} sa ${m % 60} dk`;
}
const GOAL_OPTS = {
  minutes: { label: 'Boyama süresi', unit: 'dakika', values: [30, 60, 120, 240] },
  cells: { label: 'Boyanan hücre', unit: 'hücre', values: [1000, 5000, 10000, 25000] },
  works: { label: 'Tamamlanan eser', unit: 'eser', values: [1, 2, 3, 5] },
} as const;

export function Journey() {
  const { cheers, progress } = useApp();
  const [j, setJ] = useState<J | null>(null);
  const today = dayKey();
  useEffect(() => { void getJourney().then(setJ); }, [cheers.length, progress]);
  const catalog = useMemo(() => allTemplates().map((t) => ({ id: t.id, info: { kind: t.kind, category: categoryOf(t), difficulty: t.difficulty, custom: !!t.custom, builtIn: !t.custom && !t.calendarDay && !t.miniCategory } })), []);
  if (!j) return <div className="page" />;
  const s = summarize(j, today, catalog);
  const miniDone = MINI_TEMPLATES.filter((t) => j.tp[t.id]?.done).length;
  const calDone = allTemplates().filter((t) => t.calendarDay && j.tp[t.id]?.done).length;
  const earned = BADGES.filter((b) => j.badges[b.id]).length;
  const week7 = s.days.slice(-7);
  const max7 = Math.max(60, ...week7.map((d) => d.s));
  const active30 = s.days.filter((d) => d.on).length;
  const min30 = s.days.reduce((a, d) => a + d.s, 0);
  const updateGoals = async (g: Goals) => { setJ({ ...j, goals: g }); await setGoals(g); setJ(await getJourney()); };

  return (
    <div className="page journey">
      <div className="topbar">
        <button className="icon-btn" onClick={() => back()} aria-label="Geri"><Icon name="back" /></button>
        <div className="title"><h1>Yolculuğum</h1><div className="sub">Kendi hızında, kendi renklerinle</div></div>
      </div>

      <div className="stat-grid">
        <div className="stat"><b>{s.completed}</b><span>tamamlanan eser</span><small>{s.completedColor} renkli · {s.completedMono} siyah-beyaz</small></div>
        <div className="stat"><b>{fmtInt(s.cells)}</b><span>boyanan hücre</span></div>
        <div className="stat"><b>{fmtTime(s.seconds)}</b><span>aktif boyama</span></div>
        <div className="stat"><b>{s.streak.current}</b><span>günlük seri</span><small>en uzun {s.streak.longest} gün</small></div>
        <div className="stat wide">
          <span>Ana koleksiyon · {s.collectionDone}/{s.collectionTotal}</span>
          <b>%{s.collectionTotal ? Math.floor((s.collectionDone / s.collectionTotal) * 100) : 0}</b>
          <div className="bar"><i style={{ width: `${s.collectionTotal ? (s.collectionDone / s.collectionTotal) * 100 : 0}%` }} /></div>
        </div>
      </div>
      <div className="stat-grid" style={{ marginTop: 10 }}>
        <div className="stat"><b>{miniDone}/{MINI_TEMPLATES.length}</b><span>Mini Boyama Dünyası</span><div className="bar"><i style={{ width: `${(miniDone / MINI_TEMPLATES.length) * 100}%` }} /></div></div>
        <div className="stat"><b>{calDone}</b><span>Anı Takvimi eseri</span><small>madalyalar aşağıda</small></div>
      </div>
      <p className="muted tiny journey-note">
        {s.streak.today ? 'Bugün de boyadın ✿' : s.streak.current ? `${s.streak.current} gündür boyuyorsun ✿` : 'Bir hücre boyayarak yeni bir seri başlatabilirsin.'}
      </p>

      <section className="section">
        <div className="section-head"><h2>Son 7 gün</h2><span className="muted tiny">dakika</span></div>
        <div className="card week-bars" role="img" aria-label={`Son 7 gün: ${week7.map((d) => `${Math.round(d.s / 60)} dakika`).join(', ')}`}>
          {week7.map((d) => (
            <div key={d.key} className={'wb' + (d.key === today ? ' today' : '')}>
              <span className="v">{d.s >= 30 ? Math.round(d.s / 60) : d.on ? '·' : ''}</span>
              <i style={{ height: `${Math.max(d.on ? 6 : 2, (d.s / max7) * 100)}%` }} className={d.on ? 'on' : ''} />
              <span className="l">{new Date(d.key + 'T12:00:00').toLocaleDateString('tr-TR', { weekday: 'short' })}</span>
            </div>
          ))}
        </div>
        <div className="section-head" style={{ marginTop: 16 }}><h2>Son 30 gün</h2><span className="muted tiny">{active30} gün boyadın · {fmtTime(min30)}</span></div>
        <div className="card month-dots" role="img" aria-label={`Son 30 günde ${active30} gün boyama`}>
          {s.days.map((d) => <i key={d.key} className={d.on ? 'on' : ''} title={d.key} />)}
        </div>
        {j.legacySec > 0 && <p className="muted tiny journey-note">v0.6.0 öncesindeki {fmtTime(j.legacySec)} boyama süresi toplama eklendi; günü bilinmediği için grafiklerde görünmez.</p>}
      </section>

      <section className="section">
        <div className="section-head"><h2>Haftalık hedefler</h2>
          <label className="mini-switch"><input type="checkbox" className="switch" checked={j.goals.on} onChange={(e) => updateGoals({ ...j.goals, on: e.target.checked })} aria-label="Haftalık hedefler" /></label>
        </div>
        {j.goals.on ? (
          <div className="card list">
            {(Object.keys(GOAL_OPTS) as (keyof typeof GOAL_OPTS)[]).map((k) => {
              const o = GOAL_OPTS[k], target = j.goals[k], v = k === 'minutes' ? s.week.minutes : k === 'cells' ? s.week.cells : s.week.works;
              return (
                <div className="item goal" key={k}>
                  <span className="lbl">{o.label}{target ? <small>{fmtInt(Math.min(v, target))} / {fmtInt(target)} {o.unit}{v >= target ? ' · ulaştın ✿' : ''}</small> : <small>Kapalı</small>}</span>
                  <select className="mini-select" value={target ?? ''} aria-label={`${o.label} hedefi`} onChange={(e) => updateGoals({ ...j.goals, [k]: e.target.value ? Number(e.target.value) : undefined })}>
                    <option value="">Kapalı</option>
                    {o.values.map((x) => <option key={x} value={x}>{fmtInt(x)} {o.unit}</option>)}
                  </select>
                  {target ? <div className="bar"><i style={{ width: `${Math.min(100, (v / target) * 100)}%` }} /></div> : null}
                </div>
              );
            })}
          </div>
        ) : <p className="muted tiny journey-note">İsteğe bağlı: süre, hücre veya eser için küçük bir haftalık hedef koyabilirsin. Ulaşamasan da hiçbir şey kaybetmezsin.</p>}
      </section>

      <section className="section">
        <div className="section-head"><h2>Kategoriler</h2></div>
        <div className="card list">
          {CATEGORIES.map((c) => { const r = s.byCategory[c.id] ?? { done: 0, total: 0 }; return <Row key={c.id} label={c.name} r={r} />; })}
        </div>
        <div className="section-head" style={{ marginTop: 16 }}><h2>Zorluk</h2></div>
        <div className="card list">
          {LEVELS.map((l) => { const r = s.byDifficulty[l]; return r ? <Row key={l} label={DIFFICULTY_LABEL[l]} r={r} /> : null; })}
        </div>
      </section>

      <section className="section">
        <div className="section-head"><h2>Aylık madalyalar</h2><button className="more" onClick={() => go('takvim')}>Anı Takvimi ›</button></div>
        <div className="card list">
          {monthsBetween(CAL_START, monthOf(today)).reverse().map((m) => (
            <div className="item medal-row" key={m}>
              <span className="lbl">{monthName(m)}<small>{themeOf(m).ad}</small></span>
              <span className="medals">{MEDAL_TIERS.map((t) => <Medal key={t.tier} tier={t.tier} name={t.name} earned={!!j.medals?.[m]?.[t.tier]} theme={themeOf(m)} size={26} />)}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-head"><h2>Rozetler</h2><span className="muted tiny">{earned}/{BADGES.length}</span></div>
        <div className="badge-grid">
          {BADGES.map((b) => {
            const at = j.badges[b.id];
            return (
              <div key={b.id} className={'badge-card' + (at ? ' earned' : ' locked')} aria-label={`${b.name}: ${at ? 'kazanıldı' : 'kilitli'}. ${b.desc}`}>
                <BadgeMedal b={b} earned={!!at} />
                <b>{b.name}</b>
                <small>{at ? new Date(at).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : b.desc}</small>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function Row({ label, r }: { label: string; r: { done: number; total: number } }) {
  return (
    <div className="item prog-row">
      <span className="lbl">{label}</span>
      <span className="muted tiny">{r.done}/{r.total}</span>
      <div className="bar"><i style={{ width: `${r.total ? (r.done / r.total) * 100 : 0}%` }} /></div>
    </div>
  );
}
