/**
 * v0.8.0 Ana Sayfa: karşılama, (varsa) kutlama kartları, kaldığın yerden, günün küçük mutluluğu,
 * dünyanı keşfet ve küçük ilerleme alanı. Bütün özellikler listelenmez; ekran kısa tutulur.
 */
import { useEffect, useMemo, useState } from 'react';
import { allTemplates, collectionTemplates, templatesOf, MINI_TEMPLATES } from '../../content/registry';
import { BADGES, dayKey, dayNum, streak, type Journey } from '../../core/journey';
import { assignmentFor } from '../../content/calendar';
import { calendarAssign, getJourney, markOpened } from '../../storage/db';
import { dueDays, letterReady, type DueDay, type SpecialDay } from '../../core/personal';
import type { GameKind } from '../../core/types';
import { Icon } from '../components/Icon';
import { cardTitle, isSealed, Thumb } from '../components/Thumb';
import { go } from '../router';
import { useApp } from '../store';
import { art } from '../art';
import { Bar, Dialog, SectionHead } from '../kit';

function todaySpecial(dates: { date: string; label: string; message: string }[]) {
  const d = new Date();
  const md = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return dates.find((x) => x.date === md || x.date === d.toISOString().slice(0, 10));
}

export function Home() {
  const { progress, personal, customVersion, pdata, refreshPersonal, mysteryIds, cheers } = useApp();
  const [implicitOpen, setImplicitOpen] = useState<DueDay | null>(null);
  const all = useMemo(() => allTemplates(), [customVersion]);
  const byId = useMemo(() => new Map(all.map((t) => [t.id, t])), [all]);
  // Kaldığın yerden: en son dokunulan yarım eser
  const resume = useMemo(() => {
    const ps = [...progress.values()].filter((p) => !p.completedAt && p.paintedCount > 0).sort((a, b) => b.updatedAt - a.updatedAt);
    for (const p of ps) { const t = byId.get(p.templateId); if (t) return { t, p }; }
    return null;
  }, [progress, byId]);
  const stat = (k: GameKind) => {
    const ts = templatesOf(k);
    return { done: ts.filter((t) => progress.get(t.id)?.completedAt).length, total: ts.length };
  };
  const c = stat('color'), m = stat('monochrome');
  // Günün boyaması: gün içinde sabit; gece yarısı geçince ya da uygulamaya dönünce yenilenir
  const [today, setToday] = useState(dayKey());
  useEffect(() => {
    const tick = () => setToday(dayKey());
    document.addEventListener('visibilitychange', tick);
    const iv = window.setInterval(tick, 60_000);
    return () => { document.removeEventListener('visibilitychange', tick); clearInterval(iv); };
  }, []);
  const [dailyId, setDailyId] = useState<string>();
  const [j, setJ] = useState<Journey | null>(null);
  useEffect(() => {
    let alive = true;
    // Günün boyaması = Anı Takvimi'nde bugüne atanan eser (bir kez atanır, değişmez)
    void calendarAssign([today], (d) => assignmentFor(d, {}, collectionTemplates())).then((a) => alive && setDailyId(a[today]));
    void getJourney().then((x) => alive && setJ(x));
    return () => { alive = false; };
  }, [today, all, progress, cheers.length]); // eslint-disable-line
  const daily = dailyId ? byId.get(dailyId) : undefined;
  const dailyP = daily ? progress.get(daily.id) : undefined;
  const special = todaySpecial(personal.specialDates);
  const together = personal.relationshipStart && /^\d{4}-\d{2}-\d{2}$/.test(personal.relationshipStart) ? dayNum(today) - dayNum(personal.relationshipStart) + 1 : 0;
  // Doğum günü / yıl dönümü (Ayarlar'dan): yalnız o gün, mesaj yazıldıysa
  const implicit: SpecialDay[] = [
    personal.birthday && personal.birthdayMessage?.trim() ? { id: 'kisisel-dogum-gunu', title: 'Doğum günün kutlu olsun', date: personal.birthday.slice(-5), yearly: true, message: personal.birthdayMessage, createdAt: 0 } : null,
    personal.anniversary && personal.anniversaryMessage?.trim() ? { id: 'kisisel-yil-donumu', title: 'Yıl dönümümüz', date: personal.anniversary.slice(-5), yearly: true, message: personal.anniversaryMessage, createdAt: 0 } : null,
  ].filter(Boolean) as SpecialDay[];
  const due = [...dueDays(pdata.days, today, pdata.log), ...dueDays(implicit, today, pdata.log).filter((d) => d.isToday)];
  const isDone = (id: string) => !!progress.get(id)?.completedAt;
  const newLetters = pdata.letters.filter((l) => !pdata.log.letters[l.id] && letterReady(l, { today, isDone, collections: pdata.collections })).length;
  const miniDone = MINI_TEMPLATES.filter((t) => isDone(t.id)).length;
  const hour = new Date().getHours();
  const hi = hour < 6 ? 'İyi geceler' : hour < 12 ? 'Günaydın' : hour < 18 ? 'Merhaba' : 'İyi akşamlar';
  const name = personal.recipientName?.trim();
  const st = j ? streak(j, today) : null;
  const lastBadge = j ? Object.entries(j.badges).sort((a, b) => b[1] - a[1])[0] : undefined;
  const badge = lastBadge ? BADGES.find((b) => b.id === lastBadge[0]) : undefined;
  const oursCount = pdata.collections.length + pdata.letters.length;

  return (
    <div className="page home">
      <header className="home-head">
        <span className="logo"><img src={art.heart()} alt="" />{personal.appName || 'Renkli Anlar'}</span>
        <button className="icon-btn ghost" onClick={() => go('ayarlar')} aria-label="Ayarlar"><Icon name="settings" /></button>
      </header>

      <div className="home-main">
      <section className="greeting">
        <h1>{hi}{name ? `, ${name}` : ''}</h1>
        {personal.showGreeting !== false && personal.greeting?.trim() ? <p>{personal.greeting}</p> : null}
        {together > 0 ? <span className="together"><Icon name="heart" filled size={14} /> Birlikte {together}. günümüz</span> : null}
        {special ? <p className="small" style={{ marginTop: 8 }}><b>{special.label}</b> — {special.message}</p> : null}
      </section>

      {(due.length > 0 || newLetters > 0) && (
        <section className="section">
          {due.map((d) => (
            <button key={d.key} className="card gift-card" onClick={async () => {
              if (d.day.id.startsWith('kisisel-')) { await markOpened('days', d.key); await refreshPersonal(); setImplicitOpen(d); } else go('surprizler');
            }}>
              <span className="ico"><Icon name="gift" /></span>
              <span><b>{d.isToday ? d.day.title : 'Kaçırdığın bir sürpriz var'}</b><small>{d.isToday ? 'Bugün sana küçük bir sürpriz var' : 'Bize Özel’de seni bekliyor'}</small></span>
            </button>
          ))}
          {newLetters > 0 && (
            <button className="card gift-card" onClick={() => go('surprizler')}>
              <span className="ico"><Icon name="letter" /></span>
              <span><b>{newLetters === 1 ? 'Sana bir mektup var' : `Sana ${newLetters} mektup var`}</b><small>Bize Özel’de okuyabilirsin</small></span>
            </button>
          )}
        </section>
      )}

      <div className="home-pair">
      {resume && (() => {
        const sealed = isSealed(resume.t, mysteryIds);
        const pct = Math.floor((resume.p.paintedCount / Math.max(1, resume.p.total)) * 100);
        return (
          <section className="section">
            <button className="card continue-card tap" onClick={() => go('boya/' + encodeURIComponent(resume.t.id))} aria-label={`Kaldığın yerden devam et: ${cardTitle(resume.t, resume.p, sealed)}, yüzde ${pct}`}>
              <div className="thumb"><Thumb t={resume.t} p={resume.p} sealed={sealed} /></div>
              <div className="info">
                <small>Kaldığın yerden</small>
                <b>{cardTitle(resume.t, resume.p, sealed)}</b>
                <div className="pct"><Bar label="Kaldığın eserin ilerlemesi" pct={pct} /><span className="num">%{pct}</span></div>
                <span className="btn primary small"><Icon name="brush" /> Devam et</span>
              </div>
            </button>
          </section>
        );
      })()}

      {daily && (
        <section className="section">
          <SectionHead title="Günün küçük mutluluğu" more="Anı Takvimi" onMore={() => go('takvim')} />
          <button className="card daily-card tap" onClick={() => go('boya/' + encodeURIComponent(daily.id))}>
            <div className="thumb"><Thumb t={daily} p={dailyP} sealed={isSealed(daily, mysteryIds)} /></div>
            <div className="info">
              <small>{new Date(today + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' })}</small>
              <b>{cardTitle(daily, dailyP, isSealed(daily, mysteryIds))}</b>
              <span className="state">{dailyP?.completedAt ? 'Tamamlandı ♡' : dailyP?.paintedCount ? `%${Math.floor((dailyP.paintedCount / Math.max(1, dailyP.total)) * 100)} · devam et` : 'Boyamaya başla'}</span>
            </div>
            <span className="go" aria-hidden><Icon name={dailyP?.completedAt ? 'check' : 'chevron'} /></span>
          </button>
        </section>
      )}

      </div>

      </div>
      <div className="home-side">
      <section className="section">
        <SectionHead title="Dünyanı keşfet" />
        <div className="worlds">
          <button className="world color" onClick={() => go('dunya/color')}>
            <div className="cover"><img src={art.balloon()} alt="" /></div>
            <div className="wtext"><h2>Renkli Dünya</h2><span>{c.done}/{c.total} tamamlandı</span></div>
          </button>
          <button className="world mono" onClick={() => go('dunya/monochrome')}>
            <div className="cover"><img src={art.moon()} alt="" /></div>
            <div className="wtext"><h2>Siyah Beyaz Dünya</h2><span>{m.done}/{m.total} tamamlandı</span></div>
          </button>
          <button className="world mini" onClick={() => go('mini')}>
            <div className="cover"><img src={art.kitty()} alt="" /></div>
            <div className="wtext"><h2>Mini Boyama Dünyası</h2><span>{miniDone}/{MINI_TEMPLATES.length} tamamlandı</span></div>
          </button>
          <button className="world ours" onClick={() => go('surprizler')}>
            <div className="cover"><img src={art.envelope()} alt="" />{newLetters + due.length > 0 ? <span className="dot">{newLetters + due.length}</span> : null}</div>
            <div className="wtext"><h2>Bize Özel</h2><span>{oursCount ? `${pdata.collections.length} koleksiyon · ${pdata.letters.length} mektup` : 'Anılarımız burada'}</span></div>
          </button>
        </div>
      </section>

      <section className="section">
        <button className="card progress-strip tap" onClick={() => go('yolculuk')} aria-label="Yolculuğum">
          <span className="pill">
            <span className="streak-ico"><Icon name="sun" /></span>
            <span><b>{st?.current ? `${st.current} gün` : 'Yeni seri'}</b><small>{st?.current ? 'boyama serisi' : 'bugün bir kare yeter'}</small></span>
          </span>
          <span className="sep" />
          <span className="pill" style={{ minWidth: 0, flex: '1 1 auto' }}>
            <span style={{ minWidth: 0 }}><b>{badge ? badge.name : 'Yolculuğum'}</b><small>{badge ? 'son rozet' : 'rozetler ve istatistikler'}</small></span>
          </span>
          <Icon name="chevron" className="go" />
        </button>
      </section>

      </div>

      {implicitOpen && (
        <Dialog onClose={() => setImplicitOpen(null)} className="gift-modal">
          <img className="gift-bow" src={art.envelope()} alt="" />
          <h2>{implicitOpen.day.title}</h2>
          <p className="gift-msg">{implicitOpen.day.message}</p>
          {personal.myName?.trim() ? <p className="muted">{personal.myName}</p> : null}
          <div className="row"><button className="btn soft" onClick={() => setImplicitOpen(null)}>Kapat</button></div>
        </Dialog>
      )}
    </div>
  );
}
