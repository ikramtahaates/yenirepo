import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AUTO_FILL_LEVELS, type Settings as S } from '../../core/types';
import { dataSummary, exportBackup, importBackup, requestPersistence, resetAllData, type DataSummary } from '../../storage/db';
import { collectionTemplates } from '../../content/registry';
import { applyUpdate, checkForUpdates, type CheckResult } from '../../pwa/update';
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
  /** Uygulamayı sıfırla: 1 = silinecekleri göster, 2 = son onay (SIFIRLA yaz). */
  const [resetStep, setResetStep] = useState<0 | 1 | 2>(0);
  const [summary, setSummary] = useState<DataSummary | null>(null);
  const [word, setWord] = useState('');
  const [resetting, setResetting] = useState(false);
  /** Güncellemeleri denetle (elle). */
  const [upd, setUpd] = useState<CheckResult | 'checking' | null>(null);
  const UPD_TEXT: Record<CheckResult | 'checking', string> = {
    checking: 'Denetleniyor…', current: 'Uygulama güncel ✓', ready: 'Yeni bir sürüm hazır ♡',
    offline: 'İnternet bağlantısı yok; bağlanınca yeniden dene.', unsupported: 'Bu açılışta güncelleme denetlenemiyor.', error: 'Denetlenemedi; biraz sonra yeniden dene.',
  };
  const builtIn = collectionTemplates().length; // 100 eserlik koleksiyon (Anı Takvimi eserleri ayrıca korunur)
  const WORD = 'SIFIRLA';
  const wordOk = word.trim().toLocaleUpperCase('tr-TR') === WORD;
  const openReset = async () => { setSummary(await dataSummary()); setWord(''); setResetStep(1); };
  const doReset = async () => {
    setResetting(true);
    await resetAllData();
    // Bellekteki durum (ilerleme, ayarlar, önizlemeler) da temizlensin: ana sayfadan yeniden başla
    location.replace(location.pathname + location.search + '#/');
    location.reload();
  };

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
            <label htmlFor="ps-name">Sevgilinin adı ya da hitap (karşılamada görünür)</label>
            <input id="ps-name" type="text" value={personal.recipientName} onChange={(e) => setPersonal({ recipientName: e.target.value })} placeholder="ör. Sevgilim" />
          </div>
          <div className="field">
            <label htmlFor="ps-greet">Karşılama mesajı</label>
            <textarea id="ps-greet" value={personal.greeting} onChange={(e) => setPersonal({ greeting: e.target.value })} />
          </div>
          <label className="check"><input type="checkbox" checked={personal.showGreeting !== false} onChange={(e) => setPersonal({ showGreeting: e.target.checked })} /> Karşılama mesajını göster</label>
        </div>
        <details className="item more-personal">
          <summary><span className="lbl">Daha fazla (isteğe bağlı)<small>İmza, ilişki başlangıcı, doğum günü, yıl dönümü</small></span></summary>
          <div className="field"><label htmlFor="ps-me">Senin adın (mektup ve kartlarda imza)</label><input id="ps-me" type="text" value={personal.myName ?? ''} onChange={(e) => setPersonal({ myName: e.target.value })} /></div>
          <div className="field"><label htmlFor="ps-start">İlişki başlangıç tarihi</label><input id="ps-start" type="date" value={personal.relationshipStart ?? ''} onChange={(e) => setPersonal({ relationshipStart: e.target.value || undefined })} /></div>
          <div className="field"><label htmlFor="ps-bd">Doğum günü</label><input id="ps-bd" type="date" value={personal.birthday ?? ''} onChange={(e) => setPersonal({ birthday: e.target.value || undefined })} /></div>
          <div className="field"><label htmlFor="ps-bdm">Doğum günü mesajı (o gün ana ekranda)</label><textarea id="ps-bdm" value={personal.birthdayMessage ?? ''} onChange={(e) => setPersonal({ birthdayMessage: e.target.value })} /></div>
          <div className="field"><label htmlFor="ps-an">Yıl dönümü</label><input id="ps-an" type="date" value={personal.anniversary ?? ''} onChange={(e) => setPersonal({ anniversary: e.target.value || undefined })} /></div>
          <div className="field" style={{ marginBottom: 0 }}><label htmlFor="ps-anm">Yıl dönümü mesajı (o gün ana ekranda)</label><textarea id="ps-anm" value={personal.anniversaryMessage ?? ''} onChange={(e) => setPersonal({ anniversaryMessage: e.target.value })} /></div>
        </details>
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
        <div className="item">
          <span className="lbl">Güncellemeler<small role="status" aria-live="polite">{upd ? UPD_TEXT[upd] : 'Yeni sürüm varsa hemen bul'}</small></span>
          {upd === 'ready'
            ? <button className="btn small primary" onClick={applyUpdate}>Şimdi güncelle</button>
            : <button className="btn small" disabled={upd === 'checking'} onClick={async () => { setUpd('checking'); setUpd(await checkForUpdates()); }}><Icon name="refresh" /> Denetle</button>}
        </div>
      </Group>

      <Group title="Sıfırlama">
        <div className="item">
          <span className="lbl">Uygulamayı sıfırla<small>Tüm ilerleme ve kişisel veriler silinir; yerleşik {builtIn} eser kalır</small></span>
          <button className="btn small danger" onClick={openReset}><Icon name="reset" /> Sıfırla</button>
        </div>
      </Group>

      {resetStep > 0 && summary && (
        <div className="overlay" onClick={() => !resetting && setResetStep(0)}>
          <div className="modal" role="alertdialog" aria-labelledby="app-reset-title" onClick={(e) => e.stopPropagation()}>
            {resetStep === 1 ? (
              <>
                <h2 id="app-reset-title">Uygulamayı sıfırla</h2>
                <p className="muted">Uygulama ilk kurulduğu hâline döner. Bu cihazdan şunlar <b>kalıcı olarak silinir</b>:</p>
                <ul className="reset-list">
                  <li><b>{summary.progress}</b> eserdeki ilerleme{summary.completed ? ` (${summary.completed} tamamlanmış eser ve galeri)` : ''} — renkli, siyah-beyaz ve bölüm bölüm boyamalar</li>
                  <li><b>{summary.custom}</b> Bize Özel / Atölye eseri (fotoğraflarından üretilen ve içe aktarılan boyamalar)</li>
                  <li><b>{summary.favorites}</b> favori ve açılan sürprizler</li>
                  <li>Ayarlar (tema, boyama yöntemi, fırça, palet konumu…) ve kişiselleştirme (isim, karşılama mesajı)</li>
                </ul>
                <p className="muted tiny" style={{ marginTop: 10 }}>Korunanlar:</p>
                <ul className="reset-list keep">
                  <li>Yerleşik {builtIn} eser ve Anı Takvimi eserleri, uygulamanın kendisi ve internetsiz çalışma</li>
                </ul>
                <div className="row">
                  <button className="btn soft" onClick={doExport}><Icon name="download" /> Önce yedek al</button>
                  <button className="btn soft" onClick={() => setResetStep(0)}>Vazgeç</button>
                  <button className="btn danger-solid" onClick={() => setResetStep(2)}>Devam et</button>
                </div>
                {msg && <p className="muted tiny" style={{ marginTop: 10 }}>{msg}</p>}
              </>
            ) : (
              <>
                <h2 id="app-reset-title">Son onay</h2>
                <p className="muted">Bu işlem <b>geri alınamaz</b>. Yedeğin yoksa silinen ilerleme geri getirilemez. Onaylamak için <b>{WORD}</b> yaz.</p>
                <input className="reset-confirm" value={word} onChange={(e) => setWord(e.target.value)} placeholder={WORD} aria-label={`Onay için ${WORD} yaz`} autoCapitalize="characters" autoComplete="off" spellCheck={false} disabled={resetting} />
                <div className="row">
                  <button className="btn soft" disabled={resetting} onClick={() => setResetStep(0)}>Vazgeç</button>
                  <button className="btn danger-solid" disabled={!wordOk || resetting} onClick={doReset}>{resetting ? 'Siliniyor…' : 'Her şeyi sil'}</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
