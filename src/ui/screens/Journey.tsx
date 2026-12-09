/** Yolculuğum (v0.6.0; v0.8.0 üç bölüm: Genel, Rozetler, İlerleme). Hesaplama kuralları değişmedi. */
import { useEffect, useMemo, useState } from 'react';
import { BADGES, dayKey, summarize, type Goals, type Journey as J } from '../../core/journey';
import { CATEGORIES } from '../../content/categories';
import { allTemplates, MINI_TEMPLATES } from '../../content/registry';
import { categoryOf } from '../../content/categories';
import { DIFFICULTY_LABEL } from '../../core/codec';
import { getJourney, setGoals } from '../../storage/db';
import { BadgeMedal } from '../components/BadgeMedal';
import { go } from '../router';
import { Bar, Group, Loading, SectionHead, Segmented, TopBar, useSticky } from '../kit';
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
  const [tab, setTab] = useSticky<'genel' | 'rozet' | 'ilerleme'>('journey:tab', 'genel');
  const today = dayKey();
  useEffect(() => { void getJourney().then(setJ); }, [cheers.length, progress]);
  const catalog = useMemo(() => allTemplates().map((t) => ({ id: t.id, info: { kind: t.kind, category: categoryOf(t), difficulty: t.difficulty, custom: !!t.custom, builtIn: !t.custom && !t.calendarDay && !t.miniCategory } })), []);
  if (!j) return <div className="page"><Loading /></div>;
  const s = summarize(j, today, catalog);
  const miniDone = MINI_TEMPLATES.filter((t) => j.tp[t.id]?.done).length;
  const calDone = allTemplates().filter((t) => t.calendarDay && j.tp[t.id]?.done).length;
  const earned = BADGES.filter((b) => j.badges[b.id]).length;
  const week7 = s.days.slice(-7);
  const max7 = Math.max(60, ...week7.map((d) => d.s));
  const active30 = s.days.filter((d) => d.on).length;
  const min30 = s.days.reduce((a, d) => a + d.s, 0);
  const updateGoals = async (g: Goals) => { setJ({ ...j, goals: g }); await setGoals(g); setJ(await getJourney()); };

  const pctOf = (d: number, t: number) => (t ? (d / t) * 100 : 0);

  return (
    <div className="page journey">
      <TopBar title="Yolculuğum" sub="Kendi hızında, kendi renklerinle" backTo="galeri" />
      <Segmented block label="Yolculuğum bölümleri" value={tab} onChange={(v) => setTab(v)} options={[['genel', 'Genel'], ['rozet', 'Rozetler'], ['ilerleme', 'İlerleme']]} />

      {tab === 'genel' && (
        <>
          <section className="card section" style={{ marginTop: 16, padding: '18px 14px 14px' }}>
            <div className="journey-hero" style={{ padding: 0 }}>
              <div><b>{s.completed}</b><span>tamamlanan eser</span></div>
              <div><b>{fmtTime(s.seconds)}</b><span>aktif boyama</span></div>
              <div><b>{fmtInt(s.cells)}</b><span>boyanan hücre</span></div>
            </div>
            <p className="journey-sub">{s.completedColor} renkli · {s.completedMono} siyah-beyaz</p>
          </section>
          <div className="stat-grid section" style={{ marginTop: 12 }}>
            <div className="stat"><b>{s.streak.current} gün</b><span>güncel seri</span></div>
            <div className="stat"><b>{s.streak.longest} gün</b><span>en uzun seri</span></div>
          </div>
          <p className="muted small journey-note">
            {s.streak.today ? 'Bugün de boyadın ✿' : s.streak.current ? `${s.streak.current} gündür boyuyorsun ✿` : 'Bir hücre boyayarak yeni bir seri başlatabilirsin; ara vermek hiçbir şeyi silmez.'}
          </p>

          <section className="section">
            <SectionHead title="Son 7 gün" aside={<span className="muted tiny">dakika</span>} />
            <div className="card week-bars" role="img" aria-label={`Son 7 gün: ${week7.map((d) => `${Math.round(d.s / 60)} dakika`).join(', ')}`}>
              {week7.map((d) => (
                <div key={d.key} className={'wb' + (d.key === today ? ' today' : '')}>
                  <span className="v">{d.s >= 30 ? Math.round(d.s / 60) : d.on ? '·' : ''}</span>
                  <i style={{ height: `${Math.max(d.on ? 6 : 2, (d.s / max7) * 100)}%` }} className={d.on ? 'on' : ''} />
                  <span className="l">{new Date(d.key + 'T12:00:00').toLocaleDateString('tr-TR', { weekday: 'short' })}</span>
                </div>
              ))}
            </div>
          </section>
          <section className="section">
            <SectionHead title="Son 30 gün" aside={<span className="muted tiny">{active30} gün · {fmtTime(min30)}</span>} />
            <div className="card month-dots" role="img" aria-label={`Son 30 günde ${active30} gün boyama`}>
              {s.days.map((d) => <i key={d.key} className={d.on ? 'on' : ''} title={d.key} />)}
            </div>
            {j.legacySec > 0 && <p className="muted tiny journey-note">v0.6.0 öncesindeki {fmtTime(j.legacySec)} boyama süresi toplama eklendi; günü bilinmediği için grafiklerde görünmez.</p>}
          </section>

          <Group title="Haftalık hedefler (isteğe bağlı)" foot={j.goals.on ? undefined : 'Süre, hücre veya eser için küçük bir haftalık hedef koyabilirsin. Ulaşamasan da hiçbir şey kaybetmezsin.'}>
            <label className="item">
              <span className="lbl"><b>Haftalık hedefler</b><small>{j.goals.on ? 'Açık' : 'Kapalı'}</small></span>
              <input type="checkbox" className="switch" checked={j.goals.on} onChange={(e) => updateGoals({ ...j.goals, on: e.target.checked })} aria-label="Haftalık hedefler" />
            </label>
            {j.goals.on && (Object.keys(GOAL_OPTS) as (keyof typeof GOAL_OPTS)[]).map((k) => {
              const o = GOAL_OPTS[k], target = j.goals[k], v = k === 'minutes' ? s.week.minutes : k === 'cells' ? s.week.cells : s.week.works;
              return (
                <div className="item goal" key={k}>
                  <span className="lbl"><b>{o.label}</b>{target ? <small>{fmtInt(Math.min(v, target))} / {fmtInt(target)} {o.unit}{v >= target ? ' · ulaştın ✿' : ''}</small> : <small>Kapalı</small>}</span>
                  <select className="input" style={{ width: 'auto', minHeight: 40 }} value={target ?? ''} aria-label={`${o.label} hedefi`} onChange={(e) => updateGoals({ ...j.goals, [k]: e.target.value ? Number(e.target.value) : undefined })}>
                    <option value="">Kapalı</option>
                    {o.values.map((x) => <option key={x} value={x}>{fmtInt(x)} {o.unit}</option>)}
                  </select>
                  {target ? <Bar pct={Math.min(100, (v / target) * 100)} /> : null}
                </div>
              );
            })}
          </Group>
        </>
      )}

      {tab === 'rozet' && (
        <>
          <section className="section">
            <SectionHead title="Rozetler" aside={<span className="muted tiny">{earned}/{BADGES.length}</span>} />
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
          <section className="section">
            <SectionHead title="Aylık madalyalar" more="Anı Takvimi" onMore={() => go('takvim')} />
            <div className="list">
              {monthsBetween(CAL_START, monthOf(today)).reverse().map((m) => (
                <div className="item medal-row" key={m}>
                  <span className="lbl"><b>{monthName(m)}</b><small>{themeOf(m).ad}</small></span>
                  <span className="medals">{MEDAL_TIERS.map((t) => <Medal key={t.tier} tier={t.tier} name={t.name} earned={!!j.medals?.[m]?.[t.tier]} theme={themeOf(m)} size={28} />)}</span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {tab === 'ilerleme' && (
        <>
          <div className="stat-grid section" style={{ marginTop: 16 }}>
            <div className="stat wide">
              <span>Ana koleksiyon · {s.collectionDone}/{s.collectionTotal}</span>
              <b>%{s.collectionTotal ? Math.floor((s.collectionDone / s.collectionTotal) * 100) : 0}</b>
              <Bar pct={pctOf(s.collectionDone, s.collectionTotal)} />
            </div>
          </div>
          <div className="stat-grid" style={{ marginTop: 10 }}>
            <div className="stat"><b>{miniDone}/{MINI_TEMPLATES.length}</b><span>Mini Boyama Dünyası</span><Bar pct={pctOf(miniDone, MINI_TEMPLATES.length)} /></div>
            <div className="stat"><b>{calDone}</b><span>Anı Takvimi eseri</span><small>madalyalar Rozetler’de</small></div>
          </div>
          <Group title="Kategoriler">
            {CATEGORIES.map((c) => { const r = s.byCategory[c.id] ?? { done: 0, total: 0 }; return <ProgRow key={c.id} label={c.name} r={r} />; })}
          </Group>
          <Group title="Zorluk">
            {LEVELS.map((l) => { const r = s.byDifficulty[l]; return r ? <ProgRow key={l} label={DIFFICULTY_LABEL[l]} r={r} /> : null; })}
          </Group>
        </>
      )}
    </div>
  );
}

function ProgRow({ label, r }: { label: string; r: { done: number; total: number } }) {
  return (
    <div className="item prog-row">
      <span className="lbl"><b>{label}</b></span>
      <span className="muted tiny">{r.done}/{r.total}</span>
      <Bar pct={r.total ? (r.done / r.total) * 100 : 0} />
    </div>
  );
}
