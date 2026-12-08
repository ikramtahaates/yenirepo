import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AUTO_FILL_LEVELS, type Settings as S } from '../../core/types';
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

      <Group title="Boyama yöntemi">
        <div className="item">
          <span className="lbl">Varsayılan yöntem<small>Boyama ekranından da tek dokunuşla değişir; seçimin kaydedilir</small></span>
          <div className="segmented">
            {([['auto', 'Otomatik'], ['brush', 'Boya'], ['tap', 'Dokun']] as [S['inputMode'], string][]).map(([k, l]) => (
              <button key={k} className={settings.inputMode === k ? 'on' : ''} onClick={() => setSettings({ inputMode: k })}>{l}</button>
            ))}
          </div>
        </div>
        <div className="item" style={{ flexWrap: 'wrap' }}>
          <span className="lbl">Otomatik tamamlama<small>Hücre bu oranda boyanınca kendiliğinden dolar (monokromda çizim toleransı)</small></span>
          <div className="segmented">
            {AUTO_FILL_LEVELS.map((l) => (
              <button key={l.value} className={settings.autoFill === l.value ? 'on' : ''} onClick={() => setSettings({ autoFill: l.value })} title={l.hint}>{l.label}</button>
            ))}
          </div>
        </div>
        <label className="item">
          <span className="lbl">Fırça kalınlığı<small>Hücre boyutuna oranla; yakınlaştırmadan bağımsız</small></span>
          <input type="range" min={0.2} max={0.8} step={0.02} value={settings.brushSize} style={{ maxWidth: 140 }} onChange={(e) => setSettings({ brushSize: Number(e.target.value) })} />
        </label>
        <Toggle k="pressure" label="Basınç hassasiyeti" hint="Apple Pencil'a bastıkça fırça kalınlaşır (destekleyen cihazlarda)" />
        <div className="item">
          <span className="lbl">Yalnızca kalem<small>Açıkken parmaklar boyamaz; yalnızca kaydırır ve yakınlaştırır</small></span>
          <div className="segmented">
            {([['auto', 'Otomatik'], ['on', 'Açık'], ['off', 'Kapalı']] as [S['pencilOnly'], string][]).map(([k, l]) => (
              <button key={k} className={settings.pencilOnly === k ? 'on' : ''} onClick={() => setSettings({ pencilOnly: k })}>{l}</button>
            ))}
          </div>
        </div>
        <div className="item">
          <span className="lbl">Palet konumu<small>Geniş ekranlarda (tablet yatay) sağ veya sol kenar</small></span>
          <div className="segmented">
            {([['bottom', 'Alt'], ['left', 'Sol'], ['right', 'Sağ']] as [S['paletteSide'], string][]).map(([k, l]) => (
              <button key={k} className={settings.paletteSide === k ? 'on' : ''} onClick={() => setSettings({ paletteSide: k })}>{l}</button>
            ))}
          </div>
        </div>
      </Group>

      <Group title="Siyah Beyaz Dünya">
        <Toggle k="keepHandInk" label="El çizimimi koru" hint="Kapalıysa tanınan çizim düzgün sembole dönüşür" />
        <label className="item">
          <span className="lbl">Mürekkep kalınlığı<small>El çizimi çizgilerinin kalınlığı</small></span>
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
