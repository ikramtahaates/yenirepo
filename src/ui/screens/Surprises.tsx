import { useMemo, useRef, useState } from 'react';
import { COLLECTIONS } from '../../content/collections';
import { allTemplates } from '../../content/registry';
import { saveCustomTemplate } from '../../storage/db';
import { openPack, packNeedsPassword } from '../../storage/pack';
import { Icon } from '../components/Icon';
import { TemplateCard } from '../components/TemplateCard';
import { back } from '../router';
import { useApp } from '../store';

export function Surprises() {
  const { progress, personal, refreshCustom, customVersion } = useApp();
  const [msg, setMsg] = useState('');
  const [letterOpen, setLetterOpen] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const completed = [...progress.values()].filter((p) => p.completedAt).length;
  const letterUnlocked = completed >= personal.letter.unlockAfterCompleted;
  const privateIds = new Set(COLLECTIONS.filter((c) => c.private).map((c) => c.id));
  const surprises = useMemo(
    () => allTemplates().filter((t) => privateIds.has(t.collection) || t.hidden || t.unlockDate || t.custom),
    [customVersion], // eslint-disable-line
  );

  const importPack = async (f: File) => {
    try {
      const text = await f.text();
      const pass = packNeedsPassword(text) ? prompt('Bu paket parola korumalı. Parolayı yaz:') ?? '' : undefined;
      const p = await openPack(text, pass);
      for (const t of p.templates) await saveCustomTemplate(t);
      await refreshCustom();
      setMsg(`“${p.name}” paketi eklendi: ${p.templates.length} boyama.${p.note ? ' — ' + p.note : ''}`);
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  return (
    <div className="page">
      <div className="topbar">
        <button className="icon-btn" onClick={() => back()} aria-label="Geri"><Icon name="back" /></button>
        <div className="title"><h1>Sürprizler</h1><div className="sub">Sana özel küçük şeyler</div></div>
      </div>

      <section className="section" style={{ marginTop: 4 }}>
        {letterUnlocked ? (
          letterOpen ? (
            <article className="card letter">
              <h2>{personal.letter.title}</h2>
              {personal.letter.body}
              <div style={{ textAlign: 'right', marginTop: 16 }}>{personal.signature}</div>
            </article>
          ) : (
            <button className="card letter" style={{ width: '100%', border: 0, cursor: 'pointer', textAlign: 'center' }} onClick={() => setLetterOpen(true)}>
              <Icon name="letter" className="" /> <h2 style={{ marginTop: 8 }}>Senin için bir mektup var</h2>
              <span className="muted">Açmak için dokun</span>
            </button>
          )
        ) : (
          <div className="card letter" style={{ textAlign: 'center' }}>
            <h2>Kilitli bir mektup</h2>
            <span className="muted">{personal.letter.unlockAfterCompleted - completed} boyama daha tamamlayınca açılacak.</span>
          </div>
        )}
      </section>

      <section className="section">
        <div className="section-head"><h2>Gizli koleksiyonlar</h2></div>
        {surprises.length ? (
          <div className="grid-cards">{surprises.map((t, i) => <TemplateCard key={t.id} t={t} p={progress.get(t.id)} index={i} />)}</div>
        ) : (
          <div className="notice">Henüz gizli bir boyama yok. Sana gönderilen bir <b>.renkli.json</b> paketi varsa aşağıdan ekleyebilirsin.</div>
        )}
      </section>

      <section className="section">
        <button className="btn soft" onClick={() => file.current?.click()}><Icon name="gift" /> Paket içe aktar</button>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => e.target.files?.[0] && importPack(e.target.files[0])} />
        {msg && <p className="muted">{msg}</p>}
      </section>
    </div>
  );
}
