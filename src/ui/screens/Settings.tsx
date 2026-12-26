/**
 * v0.8.0 Ayarlar: gruplandırılmış, iOS ayarları düzeni. Kişiselleştirme, Görünüm, Boyama, Yedekleme ve
 * Aktarma, Güncellemeler, Diğer; en altta ayrı ve dikkatli "Verileri sıfırla" bölümü (iki aşamalı onay
 * ve güvenlik mekanizmaları v0.5.0'daki gibi). Hiçbir ayar kaldırılmadı.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AUTO_FILL_LEVELS, type Settings as S } from '../../core/types';
import { dataSummary, exportBackup, importBackup, requestPersistence, resetAllData, type DataSummary } from '../../storage/db';
import { collectionTemplates } from '../../content/registry';
import { applyUpdate, checkForUpdates, forceUpdate, type CheckResult } from '../../pwa/update';
import { Icon } from '../components/Icon';
import { go } from '../router';
import { useApp } from '../store';
import { downloadBlob } from '../util';
import { Dialog, Group, Row, Segmented, Sheet, TopBar } from '../kit';
import { isPreviewHost, loadSampleData } from '../sample';

function Toggle({ label, hint, k, icon }: { label: string; hint?: string; k: keyof S; icon?: string }) {
  const { settings, setSettings } = useApp();
  return (
    <label className="item">
      {icon ? <span className="lead"><Icon name={icon} /></span> : null}
      <span className="lbl"><b>{label}</b>{hint && <small>{hint}</small>}</span>
      <input type="checkbox" className="switch" checked={!!settings[k]} onChange={(e) => setSettings({ [k]: e.target.checked } as Partial<S>)} />
    </label>
  );
}

function Col({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="item col">
      <span className="lbl"><b>{label}</b>{hint && <small>{hint}</small>}</span>
      <div style={{ marginTop: 8 }}>{children}</div>
    </div>
  );
}

const NOTES = [
  'Yeni görünüm: alt sekmeler (Ana Sayfa, Keşfet, Atölye, Albümüm), sade ana sayfa.',
  'Boyama ekranında daha büyük tuval, büyük palet ve odak modu.',
  'Atölye beş adımlı: fotoğraf, kadraj, tür, zorluk, önizleme.',
  'Eser önizlemeleri: gri tonlu ve çizgi önizleme; gerçek sürprizler mühürlü kalır.',
  'Bize Özel anı defteri görünümünde; Albümüm’de yarım kalanlar ayrı sekmede.',
];

export function Settings() {
  const { settings, setSettings, personal, setPersonal, refreshProgress, refreshCustom, refreshPersonal } = useApp();
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [usage, setUsage] = useState('');
  const [msg, setMsg] = useState('');
  const [info, setInfo] = useState<null | 'notes' | 'guide' | 'privacy' | 'about'>(null);
  const file = useRef<HTMLInputElement>(null);
  /** Uygulamayı sıfırla: 1 = silinecekleri göster, 2 = son onay (SIFIRLA yaz). */
  const [resetStep, setResetStep] = useState<0 | 1 | 2>(0);
  const [summary, setSummary] = useState<DataSummary | null>(null);
  const [word, setWord] = useState('');
  const [resetting, setResetting] = useState(false);
  const [upd, setUpd] = useState<CheckResult | 'checking' | null>(null);
  const UPD_TEXT: Record<CheckResult | 'checking', string> = {
    checking: 'Denetleniyor…', slow: 'Yeni sürüm iniyor; bağlantı yavaş. Biraz sonra yeniden dene.', stuck: 'Yeni sürüm var ama inmedi. Yenileyince boyamaların silinmez.', current: 'Uygulama güncel ✓', ready: 'Yeni bir sürüm hazır ♡',
    offline: 'İnternet bağlantısı yok; bağlanınca yeniden dene.', unsupported: 'Bu açılışta güncelleme denetlenemiyor.', error: 'Denetlenemedi; biraz sonra yeniden dene.',
  };
  const builtIn = collectionTemplates().length;
  const WORD = 'SIFIRLA';
  const wordOk = word.trim().toLocaleUpperCase('tr-TR') === WORD;
  const openReset = async () => { setSummary(await dataSummary()); setWord(''); setResetStep(1); };
  const doReset = async () => {
    setResetting(true);
    await resetAllData();
    location.replace(location.pathname + location.search + '#/');
    location.reload();
  };
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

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
      await refreshPersonal();
      setMsg(`Geri yüklendi: ${r.progress} ilerleme, ${r.custom} özel boyama.`);
    } catch (e) {
      setMsg('Geri yükleme başarısız: ' + (e as Error).message);
    }
  };

  return (
    <div className="page settings">
      <TopBar title="Ayarlar" backTo="" />

      <Group title="Kişiselleştirme" foot="Boş bırakılan alanlar uygulamada hiçbir yerde görünmez.">
        <div className="item col">
          <div className="field">
            <label htmlFor="ps-name">Sevgilinin adı ya da hitap</label>
            <input id="ps-name" type="text" value={personal.recipientName} onChange={(e) => setPersonal({ recipientName: e.target.value })} placeholder="ör. Sevgilim" />
          </div>
          <div className="field">
            <label htmlFor="ps-greet">Karşılama mesajı</label>
            <textarea id="ps-greet" value={personal.greeting} onChange={(e) => setPersonal({ greeting: e.target.value })} />
          </div>
          <label className="check" style={{ paddingBottom: 0 }}><input type="checkbox" checked={personal.showGreeting !== false} onChange={(e) => setPersonal({ showGreeting: e.target.checked })} /> Karşılama mesajını göster</label>
        </div>
        <details className="item col more-personal">
          <summary className="lbl" style={{ cursor: 'pointer', listStyle: 'none' }}><b>İsimler ve özel tarihler</b><small>İmza, ilişki başlangıcı, doğum günü, yıl dönümü</small></summary>
          <div style={{ marginTop: 12 }}>
            <div className="field"><label htmlFor="ps-me">Senin adın (mektup ve kartlarda imza)</label><input id="ps-me" type="text" value={personal.myName ?? ''} onChange={(e) => setPersonal({ myName: e.target.value })} /></div>
            <div className="field"><label htmlFor="ps-start">İlişki başlangıç tarihi</label><input id="ps-start" type="date" value={personal.relationshipStart ?? ''} onChange={(e) => setPersonal({ relationshipStart: e.target.value || undefined })} /></div>
            <div className="field"><label htmlFor="ps-bd">Doğum günü</label><input id="ps-bd" type="date" value={personal.birthday ?? ''} onChange={(e) => setPersonal({ birthday: e.target.value || undefined })} /></div>
            <div className="field"><label htmlFor="ps-bdm">Doğum günü mesajı (o gün ana ekranda)</label><textarea id="ps-bdm" value={personal.birthdayMessage ?? ''} onChange={(e) => setPersonal({ birthdayMessage: e.target.value })} /></div>
            <div className="field"><label htmlFor="ps-an">Yıl dönümü</label><input id="ps-an" type="date" value={personal.anniversary ?? ''} onChange={(e) => setPersonal({ anniversary: e.target.value || undefined })} /></div>
            <div className="field" style={{ marginBottom: 0 }}><label htmlFor="ps-anm">Yıl dönümü mesajı (o gün ana ekranda)</label><textarea id="ps-anm" value={personal.anniversaryMessage ?? ''} onChange={(e) => setPersonal({ anniversaryMessage: e.target.value })} /></div>
          </div>
        </details>
      </Group>

      <Group title="Görünüm">
        <Col label="Tema" hint="Boyama tuvalindeki eser renkleri temadan etkilenmez">
          <Segmented block label="Tema" value={settings.theme} onChange={(k) => setSettings({ theme: k })} options={[['light', 'Açık'], ['dark', 'Koyu'], ['system', 'Sistem']]} />
        </Col>
        <Toggle k="celebrations" label="Kutlama animasyonları" hint="Eser bitince yumuşak ışıma ve süzülen parçacıklar" />
        <Row label="Hareketi Azalt" hint={reduce ? 'Açık: animasyonlar ve gecikmeler kapalı' : 'Cihaz ayarını izler (Erişilebilirlik → Hareket)'} />
        <Col label="Siyah-beyaz tamamlanan görünüm" hint="Gerçek semboller ya da gri ton">
          <Segmented block label="Siyah-beyaz görünüm" value={settings.monoPreview} onChange={(k) => setSettings({ monoPreview: k })} options={[['symbols', 'Sembol'], ['gray', 'Gri']]} />
        </Col>
      </Group>

      <Group title="Boyama">
        <Col label="Varsayılan yöntem" hint="Boyama ekranından da tek dokunuşla değişir">
          <Segmented block label="Varsayılan yöntem" value={settings.inputMode} onChange={(k) => setSettings({ inputMode: k })} options={[['auto', 'Otomatik'], ['brush', 'Boya'], ['tap', 'Dokun']]} />
        </Col>
        <Col label="Otomatik tamamlama" hint="Hücre bu oranda boyanınca kendiliğinden dolar (siyah-beyazda çizim toleransı)">
          <Segmented block label="Otomatik tamamlama" value={settings.autoFill} onChange={(v) => setSettings({ autoFill: v })} options={AUTO_FILL_LEVELS.map((l) => [l.value, l.label] as [number, string])} />
        </Col>
        <label className="item col">
          <span className="lbl"><b>Fırça kalınlığı</b><small>Hücre boyutuna oranla; yakınlaştırmadan bağımsız</small></span>
          <input type="range" min={0.2} max={0.8} step={0.02} value={settings.brushSize} onChange={(e) => setSettings({ brushSize: Number(e.target.value) })} aria-label="Fırça kalınlığı" />
        </label>
        <Toggle k="pressure" label="Basınç hassasiyeti" hint="Apple Pencil'a bastıkça fırça kalınlaşır" />
        <Col label="Yalnızca kalem" hint="Açıkken parmaklar boyamaz; yalnız kaydırır ve yakınlaştırır">
          <Segmented block label="Yalnızca kalem" value={settings.pencilOnly} onChange={(k) => setSettings({ pencilOnly: k })} options={[['auto', 'Otomatik'], ['on', 'Açık'], ['off', 'Kapalı']]} />
        </Col>
        <Col label="Palet konumu" hint="Otomatik: tablette eser hangi konumda daha büyük görünüyorsa palet oraya (alt ya da sağ) gelir">
          <Segmented block label="Palet konumu" value={settings.paletteSide} onChange={(k) => setSettings({ paletteSide: k })} options={[['auto', 'Otomatik'], ['bottom', 'Alt'], ['left', 'Sol'], ['right', 'Sağ']]} />
        </Col>
        <Toggle k="bigPalette" label="Büyük palet" hint="Renk daireleri daha büyük" />
        <Toggle k="hideDoneColors" label="Biten renkleri gizle" hint="Tamamlanan renkler paletten kalkar" />
        <Toggle k="autoAdvance" label="Sonraki renge otomatik geç" hint="Bir renk bitince sıradakini seç" />
        <Toggle k="mysteryDefault" label="Gizemli mod varsayılan" hint="Yeni boyamalarda tuvalde soluk önizleme olmaz" />
        <Toggle k="sound" label="Yumuşak sesler" />
        <Toggle k="haptics" label="Titreşim" hint="iPhone'da tarayıcı titreşimi desteklemez" />
        <Toggle k="keepHandInk" label="El çizimimi koru (siyah-beyaz)" hint="Kapalıysa tanınan çizim düzgün sembole dönüşür" />
        <label className="item col">
          <span className="lbl"><b>Mürekkep kalınlığı (siyah-beyaz)</b><small>El çizimi çizgilerinin kalınlığı</small></span>
          <input type="range" min={0.6} max={2} step={0.1} value={settings.penWidth} onChange={(e) => setSettings({ penWidth: Number(e.target.value) })} aria-label="Mürekkep kalınlığı" />
        </label>
      </Group>

      <Group title="Yedekleme ve aktarma" foot={msg || undefined}>
        <Row icon="shield" label="Kalıcı depolama" hint={`${persisted ? 'Açık: tarayıcı verileri kendiliğinden silmez' : persisted === false ? 'Kapalı: yedek almanı öneririm' : 'Bilinmiyor'}${usage ? ` · ${usage}` : ''}`}>
          {!persisted && <button className="btn small soft" onClick={async () => setPersisted(await requestPersistence())}>İste</button>}
        </Row>
        <Row icon="download" label="Yedek al" hint="İlerleme, favoriler, kişisel boyamalar, mektuplar (.json)" onClick={doExport} chevron />
        <Row icon="upload" label="Yedeği geri yükle" hint="Mevcut veriler silinmez, birleştirilir" onClick={() => file.current?.click()} chevron />
        <Row icon="gift" label="Hediye paketi içe aktar" hint="Bize Özel’de açılır" onClick={() => go('surprizler')} chevron />
        <Row icon="pen" label="Hediye paketi hazırla" hint="Koleksiyon, mektup ve özel günlerle" onClick={() => go('hazirla')} chevron />
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
      </Group>

      <Group title="Güncellemeler">
        <Row icon="info" label="Sürüm" hint={`${__APP_VERSION__} · reklamsız · hesapsız · çevrimdışı`} />
        <div className="item">
          <span className="lead"><Icon name="refresh" /></span>
          <span className="lbl"><b>Güncellemeler</b><small role="status" aria-live="polite">{upd ? UPD_TEXT[upd] : 'Yeni sürüm varsa hemen bul'}</small></span>
          {upd === 'ready'
            ? <button className="btn small primary" onClick={applyUpdate}>Şimdi güncelle</button>
            : upd === 'stuck' ? <button className="btn small primary" onClick={async () => { setUpd('checking'); if (!(await forceUpdate())) setUpd('error'); }}>Yenile</button>
            : <button className="btn small soft" disabled={upd === 'checking'} onClick={async () => { setUpd('checking'); setUpd(await checkForUpdates()); }}>Denetle</button>}
        </div>
        <Row icon="sparkle" label="Sürüm notları" onClick={() => setInfo('notes')} chevron />
      </Group>

      <Group title="Diğer">
        <Row icon="book" label="Kullanım rehberi" onClick={() => setInfo('guide')} chevron />
        <Row icon="shield" label="Gizlilik" onClick={() => setInfo('privacy')} chevron />
        <Row icon="heart" label="Hakkında" onClick={() => setInfo('about')} chevron />
        {isPreviewHost() && (
          <Row icon="layers" label="Örnek verilerle dene" hint="Yalnız önizleme adresinde: kişisel olmayan örnek ilerleme ekler" onClick={async () => { await loadSampleData(); location.reload(); }} chevron />
        )}
      </Group>

      <Group title="Verileri sıfırla" className="danger-zone" foot={`Tüm ilerleme ve kişisel veriler silinir; yerleşik ${builtIn} eser, takvim ve mini eserler kalır. İki aşamalı onay ister.`}>
        <div className="item">
          <span className="lead" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}><Icon name="reset" /></span>
          <span className="lbl"><b>Uygulamayı sıfırla</b><small>Önce yedek almanı öneririm</small></span>
          <button className="btn small danger" onClick={openReset}>Sıfırla</button>
        </div>
      </Group>

      <Sheet open={!!info} onClose={() => setInfo(null)} title={info === 'notes' ? `Sürüm ${__APP_VERSION__}` : info === 'guide' ? 'Kullanım rehberi' : info === 'privacy' ? 'Gizlilik' : 'Hakkında'}>
        {info === 'notes' && <ul className="reset-list">{NOTES.map((n) => <li key={n}>{n}</li>)}</ul>}
        {info === 'guide' && (
          <ul className="reset-list">
            <li><b>Ana Sayfa:</b> kaldığın eser, günün küçük boyaması ve dünyalar.</li>
            <li><b>Keşfet:</b> bütün boyamalar; arama ve filtreler (sağdaki düğme).</li>
            <li><b>Boyama:</b> rengi seç, karelere dokun ya da üzerlerinden geç. İki parmakla yakınlaştır; ⋯ menüsünde ipucu, odak modu ve diğer seçenekler.</li>
            <li><b>Atölye:</b> bir fotoğrafı beş adımda boyamaya dönüştür; fotoğraf cihazdan çıkmaz.</li>
            <li><b>Albümüm:</b> tamamlananlar ve yarım kalanlar; Yolculuğum sağ üstte.</li>
            <li><b>Bize Özel:</b> koleksiyonlar, mektuplar, özel günler. Hazırlamak için kalem düğmesi.</li>
          </ul>
        )}
        {info === 'privacy' && (
          <ul className="reset-list">
            <li>Her şey bu cihazda saklanır; hesap, reklam ve analiz yok.</li>
            <li>Fotoğraflar cihazda dönüştürülür; hiçbir sunucuya yüklenmez.</li>
            <li>Hediye paketi yalnız senin oluşturduğun dosyadır; parolayla AES-GCM 256 bit şifrelenir.</li>
            <li>Tarih kilitleri sürpriz korumasıdır, güvenlik garantisi değildir: cihaz saati ileri alınırsa açılır.</li>
          </ul>
        )}
        {info === 'about' && <p className="muted">Renkli Anlar — sevilen biri için hazırlanmış, reklamsız ve çevrimdışı çalışan bir boyama uygulaması. Yerleşik çizimler bu proje için hazırlandı. Yazı tipleri: Fraunces ve Nunito (SIL OFL).</p>}
      </Sheet>

      {resetStep > 0 && summary && (
        <Dialog role="alertdialog" labelledBy="app-reset-title" onClose={() => !resetting && setResetStep(0)}>
          {resetStep === 1 ? (
            <>
              <h2 id="app-reset-title">Uygulamayı sıfırla</h2>
              <p className="muted">Uygulama ilk kurulduğu hâline döner. Bu cihazdan şunlar <b>kalıcı olarak silinir</b>:</p>
              <ul className="reset-list">
                <li><b>{summary.progress}</b> eserdeki ilerleme{summary.completed ? ` (${summary.completed} tamamlanmış eser ve albüm)` : ''} — renkli, siyah-beyaz ve bölüm bölüm boyamalar</li>
                <li><b>{summary.custom}</b> Bize Özel / Atölye eseri (fotoğraflarından üretilen ve içe aktarılan boyamalar)</li>
                <li><b>{summary.favorites}</b> favori, koleksiyonlar, mektuplar, özel günler ve açılan sürprizler</li>
                <li>Ayarlar ve kişiselleştirme (isim, karşılama mesajı)</li>
              </ul>
              <p className="muted tiny" style={{ marginTop: 10 }}>Korunanlar:</p>
              <ul className="reset-list keep">
                <li>Yerleşik {builtIn} eser, Anı Takvimi ve Mini Dünya eserleri, uygulamanın kendisi ve internetsiz çalışma</li>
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
        </Dialog>
      )}
    </div>
  );
}
