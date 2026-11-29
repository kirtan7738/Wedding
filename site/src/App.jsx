import { Fragment, useEffect, useRef, useState } from 'react';
import SvgDefs from './components/SvgDefs.jsx';
import Cover from './components/Cover.jsx';
import { LangToggle } from './components/LangToggle.jsx';
import wedding, { setLang, saveLang } from './content/wedding.js';
import OpeningLayer from './components/OpeningLayer.jsx';
import SkipButton from './components/SkipButton.jsx';
import MusicPill from './components/MusicPill.jsx';
import ScrollProgress from './components/ScrollProgress.jsx';
import Hero from './components/Hero.jsx';
import Invitation from './components/Invitation.jsx';
import Countdown from './components/Countdown.jsx';
import Moments from './components/Moments.jsx';
import Venue from './components/Venue.jsx';
import Interlude from './components/Interlude.jsx';
import Closing from './components/Closing.jsx';
import { initScroll } from './lib/scroll.js';
import { useOpening } from './opening/useOpening.js';
import { useCinema } from './cinema/useCinema.js';

/**
 * The page is a film (storyboard rev 4): one fixed WebGL world behind everything, the camera moving
 * between shots as the guest scrolls; each section is a title card over its shot.
 */
export default function App({ initialLang = null }) {
  useEffect(() => initScroll(), []);
  // Language (user, 29 Nov): no choose-language screen — the site opens in English (or the guest's earlier choice);
  // the pill switches it once the doors are open. Gujarati is a fresh client render (main.jsx), so hydration matches.
  const [lang, setLangState] = useState(initialLang || 'en');
  const chooseLang = (l) => {
    const used = setLang(l); // refill the content before React re-renders
    saveLang(used);
    const html = document.documentElement;
    html.lang = used;
    html.classList.toggle('lang-en', used === 'en');
    document.title = wedding.og.title;
    setLangState(used);
  };
  const worldRef = useRef(null);
  const opening = useOpening(worldRef);
  const { refs, state, tier, player, open, knock, knocked, skip } = opening;
  const { canvasRef } = useCinema(tier, worldRef);

  return (
    <>
      <SvgDefs />
      <canvas className="world" ref={canvasRef} aria-hidden="true" />
      <div className="film-veil" aria-hidden="true" />
      <div className="film-vignette" aria-hidden="true" />
      <div className="film-grain" aria-hidden="true" />
      {/* the first screen is the haveli gate (user, 29 Nov: no box, no language screen). One tap on the kadi knocks
          twice, starts the song (its first sung line lands with the camera) and swings the doors. */}
      {state !== 'open' && <Cover refs={refs} onOpen={open} onKnock={knock} knocked={knocked} opening={state === 'opening'} />}
      {/* the painted opening video (gate → doors → the couple); its source is set once it has downloaded */}
      {state !== 'open' && (
        <div className="opening-stage" ref={refs.stage} aria-hidden="true">
          <video ref={refs.video} muted playsInline preload="auto" disablePictureInPicture disableRemotePlayback />
          <span className="opening-stage-glow" />
        </div>
      )}
      <OpeningLayer refs={refs} tier={tier} />
      <div className="letterbox letterbox--top" aria-hidden="true" />
      <div className="letterbox letterbox--bottom" aria-hidden="true" />
      {state === 'opening' && <SkipButton onSkip={skip} />}
      <main className={`${lang === 'en' ? 'en' : 'gu'} film`} lang={lang}>
        <Hero />
        {/* switching language later remounts these so their reveals re-arm (the hero keeps its opening styles) */}
        <Fragment key={lang}>
          <Invitation />
          <Countdown />
          <Moments />
          <Venue />
          <Interlude />
          <Closing />
        </Fragment>
      </main>
      <ScrollProgress />
      <MusicPill player={player} visible={state !== 'cover'} />
      <LangToggle
        label={wedding.copy.langSwitch}
        ariaLabel={wedding.copy.langSwitchLabel}
        visible={state === 'open'}
        onToggle={() => {
          chooseLang(lang === 'en' ? 'gu' : 'en');
          requestAnimationFrame(() => window.dispatchEvent(new Event('resize'))); // ScrollTrigger re-measures
        }}
      />
    </>
  );
}
