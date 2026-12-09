/**
 * v0.7.0 — Hazırla: Bize Özel koleksiyonlar, gizli mektuplar, özel günler ve hediye paketi.
 * Hazırlayanın araçları; alıcı Bize Özel'i görür. Mektupları ve mesajları kullanıcı yazar — uygulama
 * kendi adına romantik metin üretmez. Hediyeyle gelen (mühürlü) kayıtların kilitli içeriği burada da
 * gösterilmez; yalnız silinebilir / yeniden adlandırılabilir.
 */
import { useMemo, useState } from 'react';
import { allTemplates } from '../../content/registry';
import { formatDay, moveItem, newId, type Letter, type PersonalCollection, type SpecialDay } from '../../core/personal';
import type { Template } from '../../core/types';
import { deleteLetter, deletePersonalCollection, deleteSpecialDay, saveLetter, savePersonalCollection, saveSpecialDay } from '../../storage/db';
import { createPack } from '../../storage/pack';
import { Icon } from '../components/Icon';
import { back } from '../router';
import { useApp } from '../store';
import { downloadBlob, slug } from '../util';

type Tab = 'koleksiyon' | 'mektup' | 'gun' | 'paket';

function useTemplateOptions() {
  const { customVersion } = useApp();
  return useMemo(() => {
    const all = allTemplates();
    return [
      { label: 'Kişisel boyamalar', items: all.filter((t) => t.custom) },
      { label: 'Mini Boyama Dünyası', items: all.filter((t) => t.miniCategory) },
      { label: 'Anı Takvimi', items: all.filter((t) => t.calendarDay) },
      { label: '100 eserlik koleksiyon', items: all.filter((t) => !t.custom && !t.miniCategory && !t.calendarDay) },
    ];
  }, [customVersion]);
}
function TemplateSelect({ value, onChange, label, id }: { value?: string; onChange(v?: string): void; label: string; id: string }) {
  const groups = useTemplateOptions();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)}>
        <option value="">—</option>
        {groups.map((g) => <optgroup key={g.label} label={g.label}>{g.items.map((t: Template) => <option key={t.id} value={t.id}>{t.title}{t.kind === 'monochrome' ? ' (siyah-beyaz)' : ''}</option>)}</optgroup>)}
      </select>
    </div>
  );
}

export function Prepare() {
  const [tab, setTab] = useState<Tab>('koleksiyon');
  return (
    <div className="page prepare">
      <div className="topbar">
        <button className="icon-btn" onClick={() => back('surprizler')} aria-label="Geri"><Icon name="back" /></button>
        <div className="title"><h1>Hazırla</h1><div className="sub">Koleksiyon, mektup, özel gün ve hediye paketi</div></div>
      </div>
      <div className="segmented scroll" role="tablist">
        {([['koleksiyon', 'Koleksiyonlar'], ['mektup', 'Mektuplar'], ['gun', 'Özel günler'], ['paket', 'Hediye paketi']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === 'koleksiyon' && <Collections />}
      {tab === 'mektup' && <Letters />}
      {tab === 'gun' && <Days />}
      {tab === 'paket' && <GiftPack />}
    </div>
  );
}

// ---- Koleksiyonlar ---------------------------------------------------------------------------------
function Collections() {
  const { pdata, refreshPersonal } = useApp();
  const [edit, setEdit] = useState<PersonalCollection | null>(null);
  const fresh = (): PersonalCollection => ({ id: newId('kol'), name: '', items: [], mystery: true, sequential: false, createdAt: Date.now(), updatedAt: Date.now() });
  return (
    <section className="section">
      {!edit && (
        <>
          <div className="card list">
            {pdata.collections.map((c) => (
              <div className="item" key={c.id}>
                <span className="lbl">{c.name}<small>{c.items.length} boyama{c.sealed ? ' · hediye olarak geldi' : ''}{c.mystery ? ' · gizemli' : ''}{c.sequential ? ' · sırayla' : ''}</small></span>
                <button className="btn small" onClick={() => setEdit(c)}>Düzenle</button>
              </div>
            ))}
            {!pdata.collections.length && <div className="item"><span className="muted tiny">Henüz kişisel koleksiyon yok.</span></div>}
          </div>
          <button className="btn primary" style={{ marginTop: 12 }} onClick={() => setEdit(fresh())}><Icon name="plus" /> Yeni koleksiyon</button>
        </>
      )}
      {edit && <CollectionEditor c={edit} onDone={async () => { setEdit(null); await refreshPersonal(); }} />}
    </section>
  );
}

function CollectionEditor({ c, onDone }: { c: PersonalCollection; onDone(): Promise<void> }) {
  const [v, setV] = useState(c);
  const [add, setAdd] = useState<string>();
  const set = (patch: Partial<PersonalCollection>) => setV((x) => ({ ...x, ...patch }));
  const save = async () => { if (!v.name.trim()) return; await savePersonalCollection({ ...v, name: v.name.trim(), updatedAt: Date.now() }); await onDone(); };
  const del = async () => {
    if (!confirm(`“${v.name || 'Bu koleksiyon'}” silinsin mi? İçindeki boyamalar ve boyama kayıtların silinmez.`)) return;
    await deletePersonalCollection(v.id); await onDone();
  };
  return (
    <div className="card editor" aria-label="Koleksiyon düzenle">
      <div className="field"><label htmlFor="col-name">İsim</label><input id="col-name" type="text" value={v.name} onChange={(e) => set({ name: e.target.value })} placeholder="ör. İlk Tanıştığımız Gün" /></div>
      {!v.sealed && <>
        <div className="field"><label htmlFor="col-desc">Açıklama (isteğe bağlı)</label><textarea id="col-desc" value={v.description ?? ''} onChange={(e) => set({ description: e.target.value || undefined })} /></div>
        <div className="field"><label htmlFor="col-date">Tarih (isteğe bağlı)</label><input id="col-date" type="date" value={v.date ?? ''} onChange={(e) => set({ date: e.target.value || undefined })} /></div>
        <label className="check"><input type="checkbox" checked={v.mystery} onChange={(e) => set({ mystery: e.target.checked })} /> Gizemli: bitmeden resimler görünmesin</label>
        <label className="check"><input type="checkbox" checked={v.sequential} onChange={(e) => set({ sequential: e.target.checked })} /> Sırayla açılsın (isteğe bağlı)</label>
        <div className="field"><label htmlFor="col-msg">Tamamlanma mesajı (isteğe bağlı)</label><textarea id="col-msg" value={v.completionMessage ?? ''} onChange={(e) => set({ completionMessage: e.target.value || undefined })} /></div>
        <div className="field"><label>Eserler ve sıraları</label>
          <ol className="order-list">
            {v.items.map((tid, i) => {
              const t = allTemplates().find((x) => x.id === tid);
              return (
                <li key={tid}>
                  <span>{t?.title ?? 'Silinmiş eser'}</span>
                  <button className="icon-btn small" aria-label="Yukarı taşı" disabled={i === 0} onClick={() => set({ items: moveItem(v.items, i, -1) })}>↑</button>
                  <button className="icon-btn small" aria-label="Aşağı taşı" disabled={i === v.items.length - 1} onClick={() => set({ items: moveItem(v.items, i, 1) })}>↓</button>
                  <button className="icon-btn small" aria-label="Koleksiyondan çıkar" onClick={() => set({ items: v.items.filter((x) => x !== tid) })}>×</button>
                </li>
              );
            })}
          </ol>
          <TemplateSelect id="col-add" label="Eser ekle" value={add} onChange={setAdd} />
          <button className="btn small" disabled={!add || v.items.includes(add)} onClick={() => { if (add) set({ items: [...v.items, add] }); setAdd(undefined); }}>Ekle</button>
        </div>
      </>}
      {v.sealed && <p className="muted tiny">Bu koleksiyon hediye olarak geldi; içeriği sürpriz kalsın diye burada gösterilmez. Adını değiştirebilir ya da silebilirsin.</p>}
      <div className="row">
        <button className="btn primary" disabled={!v.name.trim()} onClick={save}>Kaydet</button>
        <button className="btn soft" onClick={onDone}>Vazgeç</button>
        <button className="btn danger" onClick={del}>Sil</button>
      </div>
    </div>
  );
}

// ---- Mektuplar -------------------------------------------------------------------------------------
function Letters() {
  const { pdata, refreshPersonal } = useApp();
  const [edit, setEdit] = useState<Letter | null>(null);
  const fresh = (): Letter => ({ id: newId('mektup'), title: '', body: '', unlock: {}, createdAt: Date.now() });
  return (
    <section className="section">
      <p className="muted tiny">Mektupları sen yazarsın; uygulama senin adına mektup yazmaz. Tarihe bağlı kilitler cihaz saatine dayanır: saat ileri alınırsa erken açılabilir.</p>
      {!edit && (
        <>
          <div className="card list">
            {pdata.letters.map((l) => (
              <div className="item" key={l.id}>
                <span className="lbl">{l.sealed ? 'Mühürlü mektup (hediye)' : l.title || 'Başlıksız'}<small>{[l.unlock.date && formatDay(l.unlock.date), l.unlock.templateId && 'bir eser bitince', l.unlock.collectionId && 'bir koleksiyon bitince'].filter(Boolean).join(' + ') || 'hemen okunabilir'}</small></span>
                {l.sealed
                  ? <button className="btn small danger" onClick={async () => { if (confirm('Bu mühürlü mektup silinsin mi?')) { await deleteLetter(l.id); await refreshPersonal(); } }}>Sil</button>
                  : <button className="btn small" onClick={() => setEdit(l)}>Düzenle</button>}
              </div>
            ))}
            {!pdata.letters.length && <div className="item"><span className="muted tiny">Henüz mektup yok.</span></div>}
          </div>
          <button className="btn primary" style={{ marginTop: 12 }} onClick={() => setEdit(fresh())}><Icon name="letter" /> Yeni mektup</button>
        </>
      )}
      {edit && <LetterEditor l={edit} onDone={async () => { setEdit(null); await refreshPersonal(); }} />}
    </section>
  );
}

function LetterEditor({ l, onDone }: { l: Letter; onDone(): Promise<void> }) {
  const { pdata } = useApp();
  const [v, setV] = useState(l);
  const set = (patch: Partial<Letter>) => setV((x) => ({ ...x, ...patch }));
  const setU = (patch: Partial<Letter['unlock']>) => setV((x) => ({ ...x, unlock: { ...x.unlock, ...patch } }));
  const ok = v.title.trim() && v.body.trim();
  return (
    <div className="card editor" aria-label="Mektup düzenle">
      <div className="field"><label htmlFor="let-title">Başlık</label><input id="let-title" type="text" value={v.title} onChange={(e) => set({ title: e.target.value })} /></div>
      <div className="field"><label htmlFor="let-body">Mektup</label><textarea id="let-body" rows={8} value={v.body} onChange={(e) => set({ body: e.target.value })} /></div>
      <p className="muted tiny">Açılma koşulları (isteğe bağlı; seçilenlerin hepsi sağlanınca açılır)</p>
      <div className="field"><label htmlFor="let-date">Bu tarihte veya sonra</label><input id="let-date" type="date" value={v.unlock.date ?? ''} onChange={(e) => setU({ date: e.target.value || undefined })} /></div>
      <TemplateSelect id="let-tpl" label="Bu eser tamamlanınca" value={v.unlock.templateId} onChange={(x) => setU({ templateId: x })} />
      <div className="field"><label htmlFor="let-col">Bu koleksiyon tamamlanınca</label>
        <select id="let-col" value={v.unlock.collectionId ?? ''} onChange={(e) => setU({ collectionId: e.target.value || undefined })}>
          <option value="">—</option>{pdata.collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <div className="row">
        <button className="btn primary" disabled={!ok} onClick={async () => { await saveLetter({ ...v, title: v.title.trim() }); await onDone(); }}>Kaydet</button>
        <button className="btn soft" onClick={onDone}>Vazgeç</button>
        <button className="btn danger" onClick={async () => { if (confirm('Bu mektup silinsin mi?')) { await deleteLetter(v.id); await onDone(); } }}>Sil</button>
      </div>
    </div>
  );
}

// ---- Özel günler -----------------------------------------------------------------------------------
function Days() {
  const { pdata, refreshPersonal } = useApp();
  const [edit, setEdit] = useState<SpecialDay | null>(null);
  const fresh = (): SpecialDay => ({ id: newId('gun'), title: '', date: '', yearly: true, createdAt: Date.now() });
  return (
    <section className="section">
      <p className="muted tiny">Özel gün geldiğinde ana ekranda küçük bir hediye kartı çıkar. Kaçırılan sürpriz kaybolmaz.</p>
      {!edit && (
        <>
          <div className="card list">
            {pdata.days.map((d) => (
              <div className="item" key={d.id}>
                <span className="lbl">{d.sealed ? 'Sürpriz (hediye)' : d.title}<small>{formatDay(d.date)}{d.yearly ? ' · her yıl' : ''}</small></span>
                {d.sealed
                  ? <button className="btn small danger" onClick={async () => { if (confirm('Bu sürpriz silinsin mi?')) { await deleteSpecialDay(d.id); await refreshPersonal(); } }}>Sil</button>
                  : <button className="btn small" onClick={() => setEdit(d)}>Düzenle</button>}
              </div>
            ))}
            {!pdata.days.length && <div className="item"><span className="muted tiny">Henüz özel gün yok.</span></div>}
          </div>
          <button className="btn primary" style={{ marginTop: 12 }} onClick={() => setEdit(fresh())}><Icon name="gift" /> Yeni özel gün</button>
        </>
      )}
      {edit && <DayEditor d={edit} onDone={async () => { setEdit(null); await refreshPersonal(); }} />}
    </section>
  );
}

function DayEditor({ d, onDone }: { d: SpecialDay; onDone(): Promise<void> }) {
  const { pdata } = useApp();
  const [v, setV] = useState(d);
  // Tarih girişi her zaman tam tarih; "her yıl" ise ay-gün saklanır
  const full = v.date.length === 5 ? `${new Date().getFullYear()}-${v.date}` : v.date;
  const set = (patch: Partial<SpecialDay>) => setV((x) => ({ ...x, ...patch }));
  const save = async () => { await saveSpecialDay({ ...v, title: v.title.trim(), date: v.yearly ? full.slice(5) : full }); await onDone(); };
  return (
    <div className="card editor" aria-label="Özel gün düzenle">
      <div className="field"><label htmlFor="day-title-in">İsim</label><input id="day-title-in" type="text" value={v.title} onChange={(e) => set({ title: e.target.value })} placeholder="ör. Tanıştığımız gün" /></div>
      <div className="field"><label htmlFor="day-date">Tarih</label><input id="day-date" type="date" value={full} onChange={(e) => set({ date: e.target.value })} /></div>
      <label className="check"><input type="checkbox" checked={v.yearly} onChange={(e) => set({ yearly: e.target.checked })} /> Her yıl tekrar etsin</label>
      <div className="field"><label htmlFor="day-msg">Kutlama mesajı (isteğe bağlı)</label><textarea id="day-msg" value={v.message ?? ''} onChange={(e) => set({ message: e.target.value || undefined })} /></div>
      <TemplateSelect id="day-tpl" label="Bir boyama (isteğe bağlı)" value={v.templateId} onChange={(x) => set({ templateId: x })} />
      <div className="field"><label htmlFor="day-col">Bir koleksiyon (isteğe bağlı)</label>
        <select id="day-col" value={v.collectionId ?? ''} onChange={(e) => set({ collectionId: e.target.value || undefined })}><option value="">—</option>{pdata.collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      </div>
      <div className="field"><label htmlFor="day-let">Bir mektup (isteğe bağlı)</label>
        <select id="day-let" value={v.letterId ?? ''} onChange={(e) => set({ letterId: e.target.value || undefined })}><option value="">—</option>{pdata.letters.filter((l) => !l.sealed).map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}</select>
      </div>
      <div className="row">
        <button className="btn primary" disabled={!v.title.trim() || !full} onClick={save}>Kaydet</button>
        <button className="btn soft" onClick={onDone}>Vazgeç</button>
        <button className="btn danger" onClick={async () => { if (confirm('Bu özel gün silinsin mi?')) { await deleteSpecialDay(v.id); await onDone(); } }}>Sil</button>
      </div>
    </div>
  );
}

// ---- Hediye paketi ---------------------------------------------------------------------------------
function GiftPack() {
  const { pdata, personal, customVersion } = useApp();
  const own = { collections: pdata.collections.filter((c) => !c.sealed), letters: pdata.letters.filter((l) => !l.sealed), days: pdata.days.filter((d) => !d.sealed) };
  const customs = useMemo(() => allTemplates().filter((t) => t.custom), [customVersion]);
  const [sel, setSel] = useState<Record<string, boolean>>({});
  const [name, setName] = useState('Sana bir hediye');
  const [note, setNote] = useState('');
  const [withPersonal, setWithPersonal] = useState(false);
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [msg, setMsg] = useState('');
  const on = (k: string) => !!sel[k];
  const toggle = (k: string) => setSel((s) => ({ ...s, [k]: !s[k] }));
  const build = async () => {
    const collections = own.collections.filter((c) => on('c:' + c.id));
    const letters = own.letters.filter((l) => on('l:' + l.id));
    const specialDays = own.days.filter((d) => on('d:' + d.id));
    // Pakete giren kişisel eserler: seçilenler + seçilen koleksiyon/mektup/günlerin bağlı olduğu kişisel eserler
    const need = new Set<string>([
      ...customs.filter((t) => on('t:' + t.id)).map((t) => t.id),
      ...collections.flatMap((c) => c.items), ...letters.map((l) => l.unlock.templateId ?? ''), ...specialDays.map((d) => d.templateId ?? ''),
    ]);
    const templates = customs.filter((t) => need.has(t.id));
    const personalOut = withPersonal ? Object.fromEntries(Object.entries({
      recipientName: personal.recipientName, myName: personal.myName, greeting: personal.greeting, relationshipStart: personal.relationshipStart,
      birthday: personal.birthday, birthdayMessage: personal.birthdayMessage, anniversary: personal.anniversary, anniversaryMessage: personal.anniversaryMessage,
    }).filter(([, x]) => typeof x === 'string' && x.trim())) : undefined;
    const text = await createPack({ name: name.trim() || 'Hediye', note: note.trim() || undefined, templates, format: 2, collections, letters, specialDays, personal: personalOut }, p1 || undefined);
    downloadBlob(new Blob([text], { type: 'application/json' }), `${slug(name || 'hediye')}.renkli.json`);
    setMsg(p1 ? 'Şifreli paket indirildi. Dosyayı ve parolayı ayrı kanallardan gönder.' : 'Paket indirildi (şifresiz: dosyayı ele geçiren açabilir).');
  };
  const count = Object.values(sel).filter(Boolean).length;
  return (
    <section className="section gift-steps">
      <p className="muted tiny">Paket yalnız bu cihazda hazırlanır ve dosya olarak indirilir; hiçbir sunucuya yüklenmez. Dosyayı mesajla gönderebilirsin.</p>
      <h3>1 · Eserleri seç</h3>
      <div className="card list">
        {customs.map((t) => <label className="item check" key={t.id}><input type="checkbox" checked={on('t:' + t.id)} onChange={() => toggle('t:' + t.id)} /> {t.title}</label>)}
        {!customs.length && <div className="item"><span className="muted tiny">Henüz kişisel boyama yok — Atölye'de fotoğraflarından oluşturabilirsin. Koleksiyonlara Mini Dünya eserleri de eklenebilir.</span></div>}
      </div>
      <h3>2 · Koleksiyonlar</h3>
      <div className="card list">
        {own.collections.map((c) => <label className="item check" key={c.id}><input type="checkbox" checked={on('c:' + c.id)} onChange={() => toggle('c:' + c.id)} /> {c.name} <small className="muted">({c.items.length})</small></label>)}
        {!own.collections.length && <div className="item"><span className="muted tiny">“Koleksiyonlar” sekmesinden oluşturabilirsin.</span></div>}
      </div>
      <h3>3 · Mektuplar ve özel günler</h3>
      <div className="card list">
        {own.letters.map((l) => <label className="item check" key={l.id}><input type="checkbox" checked={on('l:' + l.id)} onChange={() => toggle('l:' + l.id)} /> ✉ {l.title}</label>)}
        {own.days.map((d) => <label className="item check" key={d.id}><input type="checkbox" checked={on('d:' + d.id)} onChange={() => toggle('d:' + d.id)} /> ♡ {d.title} <small className="muted">({formatDay(d.date)})</small></label>)}
        {!own.letters.length && !own.days.length && <div className="item"><span className="muted tiny">“Mektuplar” ve “Özel günler” sekmelerinden ekleyebilirsin.</span></div>}
        <label className="item check"><input type="checkbox" checked={withPersonal} onChange={(e) => setWithPersonal(e.target.checked)} /> Kişiselleştirmeyi de ekle (isim, karşılama, özel tarihler — alıcı isterse uygular)</label>
      </div>
      <h3>4 · Açılma koşulları</h3>
      <p className="muted tiny">Mektup ve özel günlerin koşulları kendi düzenleme ekranlarında belirlenir ve pakete aynen girer.</p>
      <h3>5 · Şifrele ve indir</h3>
      <div className="card editor">
        <div className="field"><label htmlFor="gp-name">Paket adı</label><input id="gp-name" type="text" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="field"><label htmlFor="gp-note">Kısa not (isteğe bağlı)</label><input id="gp-note" type="text" value={note} onChange={(e) => setNote(e.target.value)} /></div>
        <div className="field"><label htmlFor="gp-p1">Parola (önerilir)</label><input id="gp-p1" type="password" autoComplete="new-password" value={p1} onChange={(e) => setP1(e.target.value)} /></div>
        <div className="field"><label htmlFor="gp-p2">Parola tekrar</label><input id="gp-p2" type="password" autoComplete="new-password" value={p2} onChange={(e) => setP2(e.target.value)} /></div>
        {p1 !== p2 && <p className="muted tiny" role="alert">Parolalar aynı değil.</p>}
        <button className="btn primary" disabled={!count || p1 !== p2} onClick={build}><Icon name="download" /> Paketi hazırla ve indir</button>
        {msg && <p className="muted tiny" role="status">{msg}</p>}
      </div>
    </section>
  );
}
