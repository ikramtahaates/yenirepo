/**
 * v0.7.0 gizli mektup okuma: ilk açılışta zarif zarf animasyonu ve hafif pastel kalpler; sonraki
 * okumalarda sade görünüm. Boyama ekranının üstünde değil, Bize Özel'de açılır. "Hareketi Azalt"
 * açıkken animasyon yok (genel kural + aşağıdaki stil).
 */
import type { Letter } from '../../core/personal';

export function LetterView({ letter, first, signature, onClose }: { letter: Letter; first: boolean; signature?: string; onClose(): void }) {
  return (
    <div className="overlay letter-overlay" role="dialog" aria-modal="true" aria-labelledby="letter-title" onClick={onClose}>
      {first && (
        <div className="letter-hearts" aria-hidden>
          {Array.from({ length: 9 }, (_, i) => <i key={i} style={{ left: `${8 + i * 10.5}%`, animationDelay: `${0.5 + (i % 4) * 0.35}s` }}>♥</i>)}
        </div>
      )}
      <div className={'envelope' + (first ? ' opening' : '')} onClick={(e) => e.stopPropagation()}>
        {first && <div className="env-flap" aria-hidden />}
        <article className="letter-paper">
          <h2 id="letter-title">{letter.title}</h2>
          <div className="letter-body">{letter.body}</div>
          {signature ? <div className="letter-sign">{signature}</div> : null}
          <div className="row"><button className="btn soft" onClick={onClose}>Kapat</button></div>
        </article>
      </div>
    </div>
  );
}
