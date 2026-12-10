/** Yolculuğum (v0.6.0; v0.8.0 üç bölüm: Genel, Rozetler, İlerleme). Hesaplama kuralları değişmedi. */
import { Fragment, useEffect, useMemo, useState } from 'react';
import { BADGES, dayKey, summarize, type Goals, type Journey as J } from '../../core/journey';
import { active, heatmap, lastDays, minutesText, trendReady, weeklyTrend, type ChartDay, type WeekStat } from '../../core/journeyCharts';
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
  const updateGoals = async (g: Goals) => { setJ({ ...j, goals: g }); await setGoals(g); setJ(await getJourney()); };

  const pctOf = (d: number, t: number) => (t ? (d / t) * 100 : 0);

  return (
    <div className="page journey">
      <TopBar title="Yolculuğum" sub="Kendi hızında, kendi renklerinle" backTo="galeri" />
      <Segmented block label="Yolculuğum bölümleri" value={tab} onChange={(v) => setTab(v)} options={[['genel', 'Genel'], ['rozet', 'Rozetler'], ['ilerleme', 'İlerleme']]} />

      {tab === 'genel' && (
        <>
          {/* v0.8.2 G3: tek öne çıkan değer (bu hafta) + seri; toplamlar ikincil satırda */}
          <section className="card section week-hero" style={{ marginTop: 16 }}>
            <div className="wh-main">
              <span className="wh-k">Bu hafta</span>
              <b className="wh-v">{minutesText(s.week.minutes * 60)}</b>
              <span className="wh-sub">{fmtInt(s.week.cells)} hücre · {s.week.works} eser</span>
            </div>
            <div className="wh-streak" aria-label={`Güncel seri ${s.streak.current} gün, en uzun seri ${s.streak.longest} gün`}>
              <b>{s.streak.current}</b><span>gün seri</span><small>en uzun {s.streak.longest}</small>
            </div>
          </section>
          <div className="journey-totals">
            <div><b>{s.completed}</b><span>tamamlanan eser</span></div>
            <div><b>{fmtTime(s.seconds)}</b><span>toplam boyama</span></div>
            <div><b>{fmtInt(s.cells)}</b><span>boyanan hücre</span></div>
          </div>
          <p className="muted small journey-note">
            {s.completedColor} renkli · {s.completedMono} siyah-beyaz.{' '}
            {s.streak.today ? 'Bugün de boyadın ✿' : s.streak.current ? `${s.streak.current} gündür boyuyorsun ✿` : 'Bir hücre boyayarak yeni bir seri başlatabilirsin; ara vermek hiçbir şeyi silmez.'}
          </p>

          <Week7 days={lastDays(j, today, 7)} today={today} />
          <Month30 j={j} today={today} />
          <Trend weeks={weeklyTrend(j, today, 8)} />
          {j.legacySec > 0 && <p className="muted tiny journey-note">v0.6.0 öncesindeki {fmtTime(j.legacySec)} boyama süresi toplama eklendi; günü bilinmediği için grafiklerde görünmez.</p>}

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
                  {target ? <Bar label={`${o.label} hedefi`} pct={Math.min(100, (v / target) * 100)} /> : null}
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
              <Bar label="Ana koleksiyon" pct={pctOf(s.collectionDone, s.collectionTotal)} />
            </div>
          </div>
          <div className="stat-grid" style={{ marginTop: 10 }}>
            <div className="stat"><b>{miniDone}/{MINI_TEMPLATES.length}</b><span>Mini Boyama Dünyası</span><Bar label="Mini Boyama Dünyası" pct={pctOf(miniDone, MINI_TEMPLATES.length)} /></div>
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
      <Bar label={label} pct={r.total ? (r.done / r.total) * 100 : 0} />
    </div>
  );
}

// ---- v0.8.2 G3 grafikleri ------------------------------------------------------------------------
const longDate = (key: string) => new Date(key + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
const shortDay = (key: string) => new Date(key + 'T12:00:00').toLocaleDateString('tr-TR', { weekday: 'short' });
const dayText = (d: ChartDay) => active(d)
  ? `${longDate(d.key)}: ${minutesText(d.s)} · ${fmtInt(d.c)} hücre${d.d ? ` · ${d.d} eser tamamlandı` : ''}`
  : `${longDate(d.key)}: boyama kaydı yok`;

/** Son 7 gün: dakika ya da hücre çubukları; çubuğa dokununca o günün değerleri. */
function Week7({ days, today }: { days: ChartDay[]; today: string }) {
  const [metric, setMetric] = useSticky<'s' | 'c'>('journey:metric', 's');
  const [sel, setSel] = useState(today);
  const any = days.some(active);
  const val = (d: ChartDay) => (metric === 's' ? d.s : d.c);
  const max = Math.max(metric === 's' ? 600 : 50, ...days.map(val));
  const cur = days.find((d) => d.key === sel) ?? days[days.length - 1];
  return (
    <section className="section">
      <SectionHead title="Son 7 gün" aside={any ? <Segmented className="seg-small" label="Gösterilen değer" value={metric} onChange={setMetric} options={[['s', 'Dakika'], ['c', 'Hücre']]} /> : undefined} />
      {!any ? (
        <p className="card chart-empty">İlk boyamandan sonra burada günlerin görünecek: her gün kaç dakika boyadığın ve kaç hücre doldurduğun.</p>
      ) : (
        <div className="card chart-card">
          <div className="bars7" role="group" aria-label={`Son 7 gün, ${metric === 's' ? 'dakika' : 'hücre'}`}>
            {days.map((d) => {
              const v = val(d), on = active(d);
              const h = on ? Math.max(4, (v / max) * 100) : 0;
              return (
                <button key={d.key} type="button" className={'b7' + (d.key === today ? ' today' : '') + (d.key === cur.key ? ' sel' : '') + (on ? '' : ' none')}
                  onClick={() => setSel(d.key)} aria-pressed={d.key === cur.key} aria-label={dayText(d)}>
                  <span className="v" aria-hidden>{d.key === cur.key && on ? (metric === 's' ? Math.max(0, Math.round(d.s / 60)) || '<1' : fmtInt(d.c)) : ''}</span>
                  <span className="col" aria-hidden>{on ? <i style={{ height: `${h}%` }} /> : <i className="tick" />}</span>
                  <span className="l" aria-hidden>{shortDay(d.key)}</span>
                </button>
              );
            })}
          </div>
          <p className="chart-cap" aria-live="polite">{dayText(cur)}</p>
        </div>
      )}
    </section>
  );
}

const WEEKDAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
/** Son 30 gün: pazartesi başlangıçlı yoğunluk takvimi (4 ton, hücre sayısına göre). */
function Month30({ j, today }: { j: J; today: string }) {
  const h = heatmap(j, today, 30);
  const [sel, setSel] = useState<string | null>(null);
  const cur = sel ? h.weeks.flat().find((c) => c.key === sel) : undefined;
  return (
    <section className="section">
      <SectionHead title="Son 30 gün" aside={h.activeDays ? <span className="muted tiny">{h.activeDays} gün · {minutesText(h.seconds)}</span> : undefined} />
      {!h.activeDays ? (
        <p className="card chart-empty">Boyadığın günler bu takvimde renklenir; ne kadar çok hücre, o kadar koyu ton.</p>
      ) : (
        <div className="card chart-card">
          <div className="heat" role="img" aria-label={`Son 30 günde ${h.activeDays} gün boyama, toplam ${minutesText(h.seconds)} ve ${fmtInt(h.cells)} hücre`}>
            <span className="hm" />
            {WEEKDAYS.map((w) => <span key={w} className="hd">{w}</span>)}
            {h.weeks.map((wk) => (
              <Fragment key={wk[0].key}>
                <span className="hm">{wk.find((c) => c.monthStart) ? new Date(wk.find((c) => c.monthStart)!.key + 'T12:00:00').toLocaleDateString('tr-TR', { month: 'short' }) : ''}</span>
                {wk.map((c) => (
                  <span key={c.key} className={`hc l${c.level}` + (c.inRange ? '' : ' out') + (c.key === today ? ' today' : '') + (c.key === sel ? ' sel' : '')}
                    onClick={c.inRange ? () => setSel(c.key === sel ? null : c.key) : undefined} title={c.inRange ? dayText(c) : undefined}>
                    <small>{Number(c.key.slice(8))}</small>
                  </span>
                ))}
              </Fragment>
            ))}
          </div>
          <div className="heat-foot">
            <p className="chart-cap" aria-live="polite">{cur ? dayText(cur) : 'Bir güne dokunarak ayrıntısını gör.'}</p>
            <span className="heat-legend" aria-hidden>Az <i className="hc l1" /><i className="hc l2" /><i className="hc l3" /><i className="hc l4" /> Çok</span>
          </div>
        </div>
      )}
    </section>
  );
}

/** Haftalık eğilim: son 8 haftanın toplam dakikası; en az iki haftalık gerçek veri yoksa gösterilmez. */
function Trend({ weeks }: { weeks: WeekStat[] }) {
  const [sel, setSel] = useState(weeks.length - 1);
  if (!trendReady(weeks)) {
    return weeks.some((w) => w.has) ? <p className="muted tiny journey-note">İki farklı haftada boyadığında haftalık eğilim burada görünür.</p> : null;
  }
  const max = Math.max(600, ...weeks.map((w) => w.s));
  const label = (w: WeekStat) => new Date(w.key + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
  const cur = weeks[sel];
  const txt = (w: WeekStat) => `${label(w)} haftası: ${w.has ? `${minutesText(w.s)} · ${fmtInt(w.c)} hücre · ${w.days} gün` : 'boyama kaydı yok'}`;
  return (
    <section className="section">
      <SectionHead title="Haftalık eğilim" aside={<span className="muted tiny">son 8 hafta · dakika</span>} />
      <div className="card chart-card">
        <div className="bars8" role="group" aria-label="Son 8 haftanın boyama süresi">
          {weeks.map((w, i) => (
            <button key={w.key} type="button" className={'b8' + (i === sel ? ' sel' : '') + (w.has ? '' : ' none')} onClick={() => setSel(i)} aria-pressed={i === sel} aria-label={txt(w)}>
              <span className="col" aria-hidden>{w.has ? <i style={{ height: `${Math.max(4, (w.s / max) * 100)}%` }} /> : <i className="tick" />}</span>
              <span className="l" aria-hidden>{i === weeks.length - 1 ? 'Bu h.' : label(w)}</span>
            </button>
          ))}
        </div>
        <p className="chart-cap" aria-live="polite">{txt(cur)}</p>
      </div>
    </section>
  );
}
