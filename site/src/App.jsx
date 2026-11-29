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
          // keep the guest's place (QA 29 Nov: it jumped back to the invitation). The sections remount; while the old ones
          // are torn down the page is briefly only the hero tall and the browser clamps the scroll — so hold the height,
          // then put the same section back at the same spot.
          const main = document.querySelector('main');
          const here = document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('section[id]');
          const id = here?.id;
          const at = here ? here.getBoundingClientRect().top : 0;
          if (main) main.style.minHeight = `${main.offsetHeight}px`;
          chooseLang(lang === 'en' ? 'gu' : 'en');
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              if (main) main.style.minHeight = '';
              const el = id && document.getElementById(id);
              if (el) {
                const y = el.getBoundingClientRect().top + window.scrollY - at;
                if (window.__lenis) window.__lenis.scrollTo(y, { immediate: true });
                else window.scrollTo(0, y);
              }
              window.dispatchEvent(new Event('resize')); // ScrollTrigger re-measures
            }),
          );
        }}
      />
    </>
  );
}
