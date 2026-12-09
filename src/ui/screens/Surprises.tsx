/**
 * Bize Özel (v0.7.0): gizli mektuplar, kişisel koleksiyonlar, özel gün sürprizleri, kişisel boyamalar ve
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
import { back, go } from '../router';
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
    <div className="page">
      <div className="topbar">
        <button className="icon-btn" onClick={() => back()} aria-label="Geri"><Icon name="back" /></button>
        <div className="title"><h1>Bize Özel</h1><div className="sub">Sana özel küçük şeyler</div></div>
        <button className="icon-btn" onClick={() => go('hazirla')} aria-label="Hazırla: koleksiyon, mektup, özel gün, hediye paketi"><Icon name="pen" /></button>
      </div>

      {due.map((d) => (
        <button key={d.key} className="card gift-card" onClick={async () => { await markOpened('days', d.key); await refreshPersonal(); setDayOpen(d); }}>
          <Icon name="gift" className="" />
          <span><b>{d.isToday ? `Bugün: ${d.day.title}` : `Kaçırdığın bir sürpriz: ${d.day.title}`}</b><small>{d.isToday ? 'Açmak için dokun ♡' : `${formatDay(d.occ)} · açmak için dokun`}</small></span>
        </button>
      ))}

      {(ready.length > 0 || locked.length > 0 || legacy) && (
        <section className="section">
          <div className="section-head"><h2>Mektuplar</h2></div>
          <div className="letter-list">
            {ready.map((l) => (
              <button key={l.id} className={'letter-item' + (pdata.log.letters[l.id] ? ' read' : ' new')} onClick={() => openLetter(l)}>
                <Icon name="letter" className="" />
                <span><b>{l.title}</b><small>{pdata.log.letters[l.id] ? 'Yeniden oku' : 'Yeni mektup · açmak için dokun'}</small></span>
              </button>
            ))}
            {locked.map((l) => (
              <div key={l.id} className="letter-item locked" aria-label="Mühürlü mektup">
                <Icon name="lock" className="" />
                <span><b>Mühürlü mektup</b><small>{letterHint(l, ctx)}</small></span>
              </div>
            ))}
            {legacy && (legacyOpen ? (
              <button className="letter-item read" onClick={() => setReading({ l: { id: 'eski', title: legacy.title, body: legacy.body, unlock: {}, createdAt: 0 }, first: false })}>
                <Icon name="letter" className="" /><span><b>{legacy.title}</b><small>Oku</small></span>
              </button>
            ) : (
              <div className="letter-item locked"><Icon name="lock" className="" /><span><b>Mühürlü mektup</b><small>{legacy.unlockAfterCompleted} boyama tamamlanınca açılacak</small></span></div>
            ))}
          </div>
        </section>
      )}

      {pdata.collections.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>Koleksiyonlarımız</h2></div>
          <div className="pcol-list">
            {pdata.collections.map((c) => {
              const pr = collectionProgress(c, isDone);
              return (
                <button key={c.id} className="card pcol" onClick={() => go('koleksiyon/' + encodeURIComponent(c.id))}>
                  <b>{c.name}</b>
                  {c.date ? <small>{formatDay(c.date)}</small> : null}
                  {c.description ? <span className="muted tiny">{c.description}</span> : null}
                  <div className="bar"><i style={{ width: `${pr.total ? (pr.done / pr.total) * 100 : 0}%` }} /></div>
                  <small>{pr.complete ? 'Tamamlandı ♡' : `${pr.done}/${pr.total} boyama`}{c.sequential ? ' · sırayla açılır' : ''}</small>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {upcoming.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>Yaklaşan günler</h2></div>
          <div className="card list">
            {upcoming.map((u) => (
              <div className="item" key={u.day.id}><span className="lbl">{u.day.sealed ? 'Bir sürpriz seni bekliyor ♡' : u.day.title}<small>{formatDay(u.occ)} · {u.inDays === 1 ? 'yarın' : `${u.inDays} gün sonra`}</small></span><Icon name="gift" className="" /></div>
            ))}
          </div>
        </section>
      )}

      {loose.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>Kişisel boyamalar</h2></div>
          <div className="grid-cards">{loose.map((t, i) => <TemplateCard key={t.id} t={t} p={progress.get(t.id)} index={i} />)}</div>
        </section>
      )}

      {empty && <div className="notice" style={{ marginTop: 16 }}>Henüz burada bir şey yok. Sana bir <b>hediye paketi</b> gönderildiyse aşağıdan ekleyebilirsin.</div>}

      <section className="section">
        <button className="btn soft" onClick={() => setImporting(true)}><Icon name="gift" /> Hediye paketi içe aktar</button>
      </section>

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
  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal gift-modal" role="dialog" aria-modal="true" aria-labelledby="day-title" onClick={(e) => e.stopPropagation()}>
        <div className="gift-bow" aria-hidden>♡</div>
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
  const personalKeys = pack?.personal ? Object.keys(pack.personal).filter((k) => String(pack.personal![k] ?? '').trim()) : [];
  return (
    <div className="overlay" onClick={() => !busy && onClose()}>
      <div className="modal form-modal" role="dialog" aria-modal="true" aria-labelledby="imp-title" onClick={(e) => e.stopPropagation()}>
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
