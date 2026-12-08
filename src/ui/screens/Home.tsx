import { useEffect, useMemo, useState } from 'react';
import { allTemplates, templatesOf } from '../../content/registry';
import { statusOf } from '../../content/pick';
import { dayKey, pickDaily, streak } from '../../core/journey';
import { dailyPick, getJourney } from '../../storage/db';
import type { GameKind } from '../../core/types';
import { Icon } from '../components/Icon';
import { TemplateCard } from '../components/TemplateCard';
import { go } from '../router';
import { useApp } from '../store';
import { ColorWorldArt, MonoWorldArt } from '../components/WorldArt';

function todaySpecial(dates: { date: string; label: string; message: string }[]) {
  const d = new Date();
  const md = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return dates.find((x) => x.date === md || x.date === d.toISOString().slice(0, 10));
}

export function Home() {
  const { progress, personal, customVersion } = useApp();
  const all = useMemo(() => allTemplates(), [customVersion]);
  const inProgress = useMemo(
    () => [...progress.values()].filter((p) => !p.completedAt && p.paintedCount > 0).sort((a, b) => b.updatedAt - a.updatedAt),
    [progress],
  );
  const stat = (k: GameKind) => {
    const ts = templatesOf(k);
    return { done: ts.filter((t) => progress.get(t.id)?.completedAt).length, total: ts.length };
  };
  const c = stat('color'), m = stat('monochrome');
  // Günün boyaması: gün içinde sabit (kaydedilir); gece yarısı geçince ya da uygulamaya dönünce yenilenir
  const [today, setToday] = useState(dayKey());
  useEffect(() => {
    const tick = () => setToday(dayKey());
    document.addEventListener('visibilitychange', tick);
    const iv = window.setInterval(tick, 60_000);
    return () => { document.removeEventListener('visibilitychange', tick); clearInterval(iv); };
  }, []);
  const [dailyId, setDailyId] = useState<string>();
  const [streakNow, setStreakNow] = useState(0);
  useEffect(() => {
    let alive = true;
    const pool = all.filter((t) => !t.custom).map((t) => ({ id: t.id, kind: t.kind, difficulty: t.difficulty, unlockDate: t.unlockDate }));
    void dailyPick(today, (avoid) => pickDaily(today, pool, (id) => statusOf(progress.get(id)), avoid)).then((id) => alive && setDailyId(id));
    void getJourney().then((j) => alive && setStreakNow(streak(j, today).current));
    return () => { alive = false; };
  }, [today, all]); // eslint-disable-line
  const daily = dailyId ? all.find((t) => t.id === dailyId) : undefined;
  const special = todaySpecial(personal.specialDates);
  const hour = new Date().getHours();
  const hi = hour < 6 ? 'İyi geceler' : hour < 12 ? 'Günaydın' : hour < 18 ? 'Merhaba' : 'İyi akşamlar';

  return (
    <div className="page">
      <div className="topbar">
        <div className="title">
          <div className="sub">{personal.appName}</div>
        </div>
        <button className="icon-btn" onClick={() => go('ayarlar')} aria-label="Ayarlar"><Icon name="settings" /></button>
      </div>

      <section className="hello card">
        <h1>{hi}{personal.recipientName ? `, ${personal.recipientName}` : ''} <span aria-hidden>♡</span></h1>
        <p className="serif">{personal.greeting}</p>
        {special ? <div className="special-note"><Icon name="sparkle" className="" /> <b>{special.label}</b> — {special.message}</div> : null}
      </section>

      <div className="worlds">
        <button className="world color" onClick={() => go('dunya/color')}>
          <ColorWorldArt />
          <span className="pill"><Icon name="palette" className="" /> {c.done}/{c.total} tamamlandı</span>
          <h2 style={{ marginTop: 10 }}>Renkli Dünya</h2>
          <p>Numaralara göre renkleri yerleştir, gizli resmi ortaya çıkar.</p>
        </button>
        <button className="world mono" onClick={() => go('dunya/monochrome')}>
          <MonoWorldArt />
          <span className="pill"><Icon name="pen" className="" /> {m.done}/{m.total} tamamlandı</span>
          <h2 style={{ marginTop: 10 }}>Siyah Beyaz Dünya</h2>
          <p>Tek renk mürekkep, küçük sembollerle sanatsal resimler.</p>
        </button>
      </div>

      {inProgress.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>Kaldığın yerden devam et</h2></div>
          <div className="hscroll">
            {inProgress.slice(0, 10).map((p) => {
              const t = all.find((x) => x.id === p.templateId);
              return t ? <TemplateCard key={t.id} t={t} p={p} wide /> : null;
            })}
          </div>
        </section>
      )}

      {daily && (
        <section className="section">
          <div className="section-head">
            <h2>Günün boyaması</h2>
            <button className="more" onClick={() => go('yolculuk')}>{streakNow > 0 ? `${streakNow} günlük seri · ` : ''}Yolculuğum ›</button>
          </div>
          <div className="hscroll"><TemplateCard t={daily} p={progress.get(daily.id)} wide /></div>
        </section>
      )}

      <section className="section">
        <div className="quick">
          <button onClick={() => go('galeri')}><Icon name="gallery" />Galeri</button>
          <button onClick={() => go('galeri/favoriler')}><Icon name="heart" />Favoriler</button>
          <button onClick={() => go('surprizler')}><Icon name="gift" />Sürprizler</button>
          <button onClick={() => go('atolye')}><Icon name="wand" />Atölye</button>
        </div>
      </section>
    </div>
  );
}
