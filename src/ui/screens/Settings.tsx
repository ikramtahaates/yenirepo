import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Settings as S } from '../../core/types';
import { exportBackup, importBackup, requestPersistence } from '../../storage/db';
import { Icon } from '../components/Icon';
import { back, go } from '../router';
import { useApp } from '../store';
import { downloadBlob } from '../util';

function Toggle({ label, hint, k }: { label: string; hint?: string; k: keyof S }) {
  const { settings, setSettings } = useApp();
  return (
    <label className="item">
      <span className="lbl">{label}{hint && <small>{hint}</small>}</span>
      <input type="checkbox" className="switch" checked={!!settings[k]} onChange={(e) => setSettings({ [k]: e.target.checked } as Partial<S>)} />
    </label>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="section">
      <div className="section-head"><h2>{title}</h2></div>
      <div className="card list">{children}</div>
    </section>
  );
}

export function Settings() {
  const { settings, setSettings, personal, setPersonal, refreshProgress, refreshCustom } = useApp();
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [usage, setUsage] = useState('');
  const [msg, setMsg] = useState('');
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted);
    navigator.storage?.estimate?.().then((e) => setUsage(`${((e.usage ?? 0) / 1024 / 1024).toFixed(1)} MB kullanılıyor`));
  }, []);

  const doExport = async () => {
    const b = await exportBackup(true);
    downloadBlob(new Blob([JSON.stringify(b)], { type: 'application/json' }), `renkli-anlar-yedek-${new Date().toISOString().slice(0, 10)}.json`);
    setMsg('Yedek indirildi. Güvenli bir yerde sakla (kişisel boyamalar da içinde).');
  };
  const doImport = async (f: File) => {
    try {
      const r = await importBackup(JSON.parse(await f.text()));
      await refreshProgress();
      await refreshCustom();
      setMsg(`Geri yüklendi: ${r.progress} ilerleme, ${r.custom} özel boyama.`);
    } catch (e) {
      setMsg('Geri yükleme başarısız: ' + (e as Error).message);
    }
  };

  return (
    <div className="page">
      <div className="topbar">
        <button className="icon-btn" onClick={() => back()} aria-label="Geri"><Icon name="back" /></button>
        <div className="title"><h1>Ayarlar</h1></div>
      </div>

      <section className="section" style={{ marginTop: 6 }}>
        <div className="segmented">
          {([['system', 'Sistem'], ['light', 'Açık'], ['dark', 'Koyu']] as [S['theme'], string][]).map(([k, l]) => (
            <button key={k} className={settings.theme === k ? 'on' : ''} onClick={() => setSettings({ theme: k })}>{l}</button>
          ))}
        </div>
      </section>

      <Group title="Boyama">
        <Toggle k="mysteryDefault" label="Gizemli mod varsayılan" hint="Yeni boyamalarda resim baştan görünmez" />
        <Toggle k="autoAdvance" label="Sonraki renge otomatik geç" hint="Bir renk bitince sıradakini seç" />
        <Toggle k="celebrations" label="Kutlama animasyonları" />
        <Toggle k="sound" label="Yumuşak sesler" />
        <Toggle k="haptics" label="Titreşim" hint="iPhone'da tarayıcı titreşimi desteklemez" />
      </Group>

      <Group title="Kalem ve Siyah Beyaz Dünya">
        <Toggle k="penPansWithFinger" label="Kalemle çizerken parmak kaydırır" hint="Apple Pencil algılanınca tek parmak ekranı taşır" />
        <Toggle k="keepHandInk" label="El çizimimi koru" hint="Kapalıysa çizimin düzgün sembole dönüşür" />
        <label className="item">
          <span className="lbl">Kalem kalınlığı<small>Çizim sırasında görünen mürekkep</small></span>
          <input type="range" min={0.6} max={2} step={0.1} value={settings.penWidth} style={{ maxWidth: 140 }} onChange={(e) => setSettings({ penWidth: Number(e.target.value) })} />
        </label>
        <label className="item">
          <span className="lbl">Tamamlanan görünüm<small>Semboller veya gri ton önizleme</small></span>
          <div className="segmented">
            <button className={settings.monoPreview === 'symbols' ? 'on' : ''} onClick={() => setSettings({ monoPreview: 'symbols' })}>Sembol</button>
            <button className={settings.monoPreview === 'gray' ? 'on' : ''} onClick={() => setSettings({ monoPreview: 'gray' })}>Gri</button>
          </div>
        </label>
      </Group>

      <Group title="Kişiselleştir">
        <div className="item" style={{ display: 'block' }}>
          <div className="field">
            <label>İsim (karşılamada görünür)</label>
            <input type="text" value={personal.recipientName} onChange={(e) => setPersonal({ recipientName: e.target.value })} placeholder="ör. Sevgilim" />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Karşılama mesajı</label>
            <textarea value={personal.greeting} onChange={(e) => setPersonal({ greeting: e.target.value })} />
          </div>
        </div>
      </Group>

      <Group title="Verilerim">
        <div className="item">
          <span className="lbl">Kalıcı depolama<small>{persisted ? 'Açık: tarayıcı verileri kendiliğinden silmez' : persisted === false ? 'Kapalı: yedek almanı öneririm' : 'Bilinmiyor'} {usage && `· ${usage}`}</small></span>
          {!persisted && <button className="btn small soft" onClick={async () => setPersisted(await requestPersistence())}>İste</button>}
        </div>
        <div className="item">
          <span className="lbl">Yedek al<small>İlerleme, favoriler, özel boyamalar (.json)</small></span>
          <button className="btn small" onClick={doExport}><Icon name="download" /> İndir</button>
        </div>
        <div className="item">
          <span className="lbl">Yedekten geri yükle<small>Mevcut veriler silinmez, birleştirilir</small></span>
          <button className="btn small" onClick={() => file.current?.click()}><Icon name="upload" /> Seç</button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
        </div>
        {msg && <div className="item"><span className="muted tiny">{msg}</span></div>}
      </Group>

      <Group title="Diğer">
        <button className="item" style={{ border: 0, background: 'none', cursor: 'pointer', textAlign: 'left' }} onClick={() => go('atolye')}>
          <span className="lbl">Atölye<small>Fotoğraftan renkli ve siyah-beyaz boyama üret</small></span><Icon name="wand" className="" />
        </button>
        <div className="item"><span className="lbl">Sürüm<small>{__APP_VERSION__} · reklamsız · hesapsız · çevrimdışı</small></span></div>
      </Group>
    </div>
  );
}
