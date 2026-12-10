/**
 * Bize Özel (v0.7.0; v0.8.0 anı defteri görünümü): gizli mektuplar, kişisel koleksiyonlar, özel gün sürprizleri, kişisel boyamalar ve
 * hediye paketi içe aktarma. Alıcının sade görünümü — düzenleme araçları ayrı ("Hazırla").
 * Kilitli mektupların içeriği, gelecekteki sürprizlerin içeriği burada görünmez.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { allTemplates, templateById } from '../../content/registry';
import { dayKey } from '../../core/journey';
import { collectionProgress, dueDays, formatDay, letterHint, letterReady, upcomingDays, type DueDay, type Letter } from '../../core/personal';
import { PERSONAL } from '../../config/personal';
import { importGift, markOpened } from '../../storage/db';
import { openPack, packNeedsPassword, type PackPayload } from '../../storage/pack';
import { Icon } from '../components/Icon';
import { LetterView } from '../components/LetterView';
import { TemplateCard } from '../components/TemplateCard';
import { go } from '../router';
import { art } from '../art';
import { Bar, Empty, Group, Row, SectionHead, TopBar, useFocusTrap } from '../kit';
import { useApp } from '../store';

export function Surprises({ openLetterId }: { openLetterId?: string }) {
  const { progress, personal, pdata, refreshPersonal, refreshCustom, customVersion } = useApp();
  const today = dayKey();
  const isDone = (id: string) => !!progress.get(id)?.completedAt;
  const ctx = { today, isDone, collections: pdata.collections };
  const [reading, setReading] = useState<{ l: Letter; first: boolean } | null>(null);
  const [dayOpen, setDayOpen] = useState<DueDay | null>(null);
  const [importing, setImporting] = useState(false);

  const openLetter = async (l: Letter) => {
    const first = await markOpened('letters', l.id);
    await refreshPersonal();
    setReading({ l, first });
  };
  // Bağlantıyla gelinen mektup: koşul (ör. az önce biten eser) mağazaya biraz geç ulaşabilir;
  // hazır olduğu anda bir kez açılır.
  const openedFor = useRef<string | null>(null);
  const target = openLetterId ? pdata.letters.find((x) => x.id === openLetterId) : undefined;
  const targetReady = !!target && letterReady(target, ctx);
  useEffect(() => {
    if (target && targetReady && openedFor.current !== target.id) { openedFor.current = target.id; void openLetter(target); }
  }, [openLetterId, targetReady]); // eslint-disable-line

  const ready = pdata.letters.filter((l) => letterReady(l, ctx)).sort((a, b) => Number(!!pdata.log.letters[a.id]) - Number(!!pdata.log.letters[b.id]));
  const locked = pdata.letters.filter((l) => !letterReady(l, ctx));
  const due = dueDays(pdata.days, today, pdata.log);
  const upcoming = upcomingDays(pdata.days, today, 400).slice(0, 5);
  const inCollections = new Set(pdata.collections.flatMap((c) => c.items));
  const loose = useMemo(() => allTemplates().filter((t) => t.custom && !inCollections.has(t.id)), [customVersion, pdata]); // eslint-disable-line
  // Eski tek mektup (personal.ts): yalnız varsayılan yer tutucu metinden farklıysa (yani biri yazdıysa)
  const legacy = personal.letter.body !== PERSONAL.letter.body ? personal.letter : null;
  const legacyOpen = [...progress.values()].filter((p) => p.completedAt).length >= (legacy?.unlockAfterCompleted ?? 0);
  const signature = personal.myName?.trim() || (personal.signature !== PERSONAL.signature ? personal.signature : '');
  const empty = !ready.length && !locked.length && !pdata.collections.length && !due.length && !upcoming.length && !loose.length && !legacy;

  return (
    <div className="page ours">
      <TopBar title="Bize Özel" backTo="" actions={<button className="icon-btn" onClick={() => go('hazirla')} aria-label="Hazırla: koleksiyon, mektup, özel gün, hediye paketi"><Icon name="pen" /></button>} />
      <section className="ours-hero">
        <img src={art.envelope()} alt="" />
        <h1>Anı defterimiz</h1>
        <p>{personal.recipientName?.trim() ? `${personal.recipientName.trim()} için` : 'Sana özel'} koleksiyonlar, mektuplar ve küçük sürprizler.</p>
      </section>

      {due.length > 0 && (
        <section className="section">
          {due.map((d) => (
            <button key={d.key} className="card gift-card" onClick={async () => { await markOpened('days', d.key); await refreshPersonal(); setDayOpen(d); }}>
              <span className="ico"><Icon name="gift" /></span>
              <span><b>{d.isToday ? `Bugün: ${d.day.title}` : `Kaçırdığın bir sürpriz: ${d.day.title}`}</b><small>{d.isToday ? 'Açmak için dokun' : `${formatDay(d.occ)} · açmak için dokun`}</small></span>
            </button>
          ))}
        </section>
      )}

      {(ready.length > 0 || locked.length > 0 || legacy) && (
        <section className="section">
          <SectionHead title="Mektuplar" />
          <div className="letter-list">
            {ready.map((l) => (
              <button key={l.id} className={'letter-item' + (pdata.log.letters[l.id] ? ' read' : ' new')} onClick={() => openLetter(l)}>
                <span className="wax" aria-hidden>♥</span>
                <b>{l.title}</b><small>{pdata.log.letters[l.id] ? 'Yeniden oku' : 'Yeni mektup · aç'}</small>
              </button>
            ))}
            {locked.map((l) => (
              <div key={l.id} className="letter-item locked" aria-label="Mühürlü mektup">
                <span className="wax" aria-hidden><Icon name="lock" size={14} /></span>
                <b>Mühürlü mektup</b><small>{letterHint(l, ctx)}</small>
              </div>
            ))}
            {legacy && (legacyOpen ? (
              <button className="letter-item read" onClick={() => setReading({ l: { id: 'eski', title: legacy.title, body: legacy.body, unlock: {}, createdAt: 0 }, first: false })}>
                <span className="wax" aria-hidden>♥</span><b>{legacy.title}</b><small>Oku</small>
              </button>
            ) : (
              <div className="letter-item locked" aria-label="Mühürlü mektup"><span className="wax" aria-hidden><Icon name="lock" size={14} /></span><b>Mühürlü mektup</b><small>{legacy.unlockAfterCompleted} boyama tamamlanınca</small></div>
            ))}
          </div>
        </section>
      )}

      {pdata.collections.length > 0 && (
        <section className="section">
          <SectionHead title="Koleksiyonlarımız" />
          <div className="pcol-list">
            {pdata.collections.map((c) => {
              const pr = collectionProgress(c, isDone);
              return (
                <button key={c.id} className="card pcol tap" onClick={() => go('koleksiyon/' + encodeURIComponent(c.id))}>
                  <b>{c.name}</b>
                  {c.date ? <small>{formatDay(c.date)}</small> : null}
                  {c.description ? <span className="muted small">{c.description}</span> : null}
                  <Bar label={c.name} pct={pr.total ? (pr.done / pr.total) * 100 : 0} />
                  <small>{pr.complete ? 'Tamamlandı ♡' : `${pr.done}/${pr.total} boyama`}{c.sequential ? ' · sırayla açılır' : ''}</small>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {upcoming.length > 0 && (
        <Group title="Yaklaşan günler">
          {upcoming.map((u) => (
            <Row key={u.day.id} icon="calendar" label={u.day.sealed ? 'Bir sürpriz seni bekliyor ♡' : u.day.title} hint={`${formatDay(u.occ)} · ${u.inDays === 1 ? 'yarın' : `${u.inDays} gün sonra`}`} />
          ))}
        </Group>
      )}

      {loose.length > 0 && (
        <section className="section">
          <SectionHead title="Kişisel boyamalar" />
          <div className="grid-cards">{loose.map((t) => <TemplateCard key={t.id} t={t} p={progress.get(t.id)} />)}</div>
        </section>
      )}

      {empty && <Empty art={art.envelope()} title="Defter henüz boş" text="Sana bir hediye paketi gönderildiyse aşağıdan ekleyebilirsin. Hazırlamak için sağ üstteki kaleme dokun." />}

      <Group title="Hediye ve hazırlık" className="prep-link">
        <Row icon="gift" label="Hediye paketi içe aktar" hint="Sana gönderilen .renkli.json dosyası" onClick={() => setImporting(true)} chevron />
        <Row icon="pen" label="Hazırla" hint="Koleksiyon, mektup, özel gün ve hediye paketi" onClick={() => go('hazirla')} chevron />
      </Group>

      {reading && <LetterView letter={reading.l} first={reading.first} signature={signature} onClose={() => setReading(null)} />}
      {dayOpen && <DayView d={dayOpen} onClose={() => setDayOpen(null)} />}
      {importing && <ImportGift onClose={() => setImporting(false)} onDone={async () => { await refreshCustom(); await refreshPersonal(); }} />}
    </div>
  );
}

function DayView({ d, onClose }: { d: DueDay; onClose(): void }) {
  const { pdata } = useApp();
  const t = d.day.templateId ? templateById(d.day.templateId) : undefined;
  const c = d.day.collectionId ? pdata.collections.find((x) => x.id === d.day.collectionId) : undefined;
  const l = d.day.letterId ? pdata.letters.find((x) => x.id === d.day.letterId) : undefined;
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="overlay" onClick={onClose}>
      <div ref={ref} tabIndex={-1} className="modal gift-modal" role="dialog" aria-modal="true" aria-labelledby="day-title" onClick={(e) => e.stopPropagation()}>
        <img className="gift-bow" src={art.envelope()} alt="" />
        <h2 id="day-title">{d.day.title}</h2>
        <p className="muted tiny">{formatDay(d.occ)}</p>
        {d.day.message ? <p className="gift-msg">{d.day.message}</p> : null}
        <div className="row">
          {t && <button className="btn primary" onClick={() => go('boya/' + encodeURIComponent(t.id))}>Boyamaya başla</button>}
          {c && <button className="btn primary" onClick={() => go('koleksiyon/' + encodeURIComponent(c.id))}>Koleksiyonu aç</button>}
          {l && <button className="btn primary" onClick={() => go('mektup/' + encodeURIComponent(l.id))}>Mektubu oku</button>}
          <button className="btn soft" onClick={onClose}>Kapat</button>
        </div>
      </div>
    </div>
  );
}

/** Hediye paketi içe aktarma: dosya → (parola) → özet → kişiselleştirme için açık seçim → içe aktar. */
function ImportGift({ onClose, onDone }: { onClose(): void; onDone(): Promise<void> }) {
  const file = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [needPass, setNeedPass] = useState(false);
  const [pass, setPass] = useState('');
  const [pack, setPack] = useState<PackPayload | null>(null);
  const [applyPersonal, setApplyPersonal] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const open = async (t: string, p?: string) => {
    setMsg('');
    try { setPack(await openPack(t, p)); } catch (e) { setMsg((e as Error).message); }
  };
  const pick = async (f: File) => {
    const t = await f.text();
    setText(t); setPack(null);
    if (packNeedsPassword(t)) setNeedPass(true); else { setNeedPass(false); await open(t); }
  };
  const run = async () => {
    if (!pack) return;
    setBusy(true);
    try {
      const r = await importGift({ templates: pack.templates, collections: pack.collections, letters: pack.letters, specialDays: pack.specialDays, personal: pack.personal }, { applyPersonal });
      await onDone();
      setMsg(`“${pack.name}” eklendi ♡ ${[r.templates && `${r.templates} boyama`, r.collections && `${r.collections} koleksiyon`, r.letters && `${r.letters} mektup`, r.days && `${r.days} özel gün`].filter(Boolean).join(', ')}${r.templatesKept ? ` · ${r.templatesKept} boyama zaten vardı` : ''}.`);
      setPack(null);
    } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  };
  const trap = useRef<HTMLDivElement>(null);
  useFocusTrap(trap);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [onClose, busy]);
  const personalKeys = pack?.personal ? Object.keys(pack.personal).filter((k) => String(pack.personal![k] ?? '').trim()) : [];
  return (
    <div className="overlay" onClick={() => !busy && onClose()}>
      <div ref={trap} tabIndex={-1} className="modal form-modal" role="dialog" aria-modal="true" aria-labelledby="imp-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="imp-title">Hediye paketi</h2>
        <p className="muted tiny">Sana gönderilen <b>.renkli.json</b> dosyasını seç. Mevcut boyamaların ve kayıtların silinmez.</p>
        <button className="btn soft" onClick={() => file.current?.click()}><Icon name="upload" /> Dosya seç</button>
        <input ref={file} type="file" accept=".json,application/json" hidden aria-label="Hediye paketi dosyası" onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
        {needPass && !pack && (
          <div className="field" style={{ marginTop: 12 }}>
            <label htmlFor="gift-pass">Parola</label>
            <input id="gift-pass" type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="off" />
            <button className="btn small" style={{ marginTop: 8 }} onClick={() => open(text, pass)}>Aç</button>
          </div>
        )}
        {pack && (
          <div className="gift-summary">
            <b>{pack.name}</b>
            {pack.note ? <p className="muted">{pack.note}</p> : null}
            <p className="muted tiny">{[pack.templates.length && `${pack.templates.length} boyama`, pack.collections?.length && `${pack.collections.length} koleksiyon`, pack.letters?.length && `${pack.letters.length} mektup`, pack.specialDays?.length && `${pack.specialDays.length} özel gün`].filter(Boolean).join(' · ')}</p>
            {personalKeys.length > 0 && (
              <label className="check"><input type="checkbox" checked={applyPersonal} onChange={(e) => setApplyPersonal(e.target.checked)} /> Kişiselleştirmeyi de uygula (isim, karşılama, özel tarihler) — mevcut ayarlarının üzerine yazar</label>
            )}
            <button className="btn primary" disabled={busy} onClick={run}>İçe aktar</button>
          </div>
        )}
        {msg && <p className="muted" role="status">{msg}</p>}
        <div className="row"><button className="btn soft" disabled={busy} onClick={onClose}>Kapat</button></div>
      </div>
    </div>
  );
}
