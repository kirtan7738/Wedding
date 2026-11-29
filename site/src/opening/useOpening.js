import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import wedding from '../content/wedding.js';
import { createMusicPlayer, attachVisibilityPause } from '../lib/audio.js';
import { createSfx } from '../lib/sfx.js';
import { detectTier } from '../lib/tier.js';
import { buildStaticOpening } from './timeline.js';
import { buildCinemaOpening, buildStillsOpening } from './cinemaTimeline.js';
import { buildVideoOpening, VIDEO_SRC, VIDEO_ARRIVE } from './videoOpening.js';
import { create2DFx } from './fx2d.js';
import { preloadConfetti } from '../fx/goldBurst2D.js';

export const OPENED_KEY = 'kankotri-opened';

/**
 * Owns the cover → opening → open lifecycle.
 * - open() is idempotent and does the gesture-bound work synchronously (audio unlock, haptic).
 * - Phones (html.video-gate): the gate is the opening video's first frame; the tap plays the video (videoOpening),
 *   downloaded in the background while the guest looks at the gate (a little more time is given if it is nearly there).
 *   Without it the same painted gate pushes in (stills opening), so the guest never sees a second, different gate.
 * - Wide screens: with the cinema world ready, the doors open and the camera flies in (cinemaTimeline); else the
 *   pre-rendered door still pushes in with 2D petals. Reduced motion gets a cross-fade everywhere.
 */
export function useOpening(worldRef) {
  const refs = {
    cover: useRef(null),
    still: useRef(null),
    glow: useRef(null),
    petals: useRef(null),
    gold: useRef(null),
    stage: useRef(null),
    video: useRef(null),
  };
  const videoUrl = useRef(null); // object URL of the downloaded opening video
  const videoPending = useRef(null); // its download, while in flight
  const [state, setState] = useState('cover');
  const [tier, setTier] = useState(null);
  const [player, setPlayer] = useState(null);
  const tierRef = useRef('2d');
  const openedRef = useRef(false);
  const tlRef = useRef(null);
  const fxRef = useRef(null);
  const ambientRef = useRef(null);
  const skippedRef = useRef(false);
  const sfxRef = useRef(null);

  useEffect(() => {
    const html = document.documentElement;
    window.__openCount = window.__openCount || 0;
    if (html.classList.contains('opened') || !html.classList.contains('js')) {
      openedRef.current = true;
      html.classList.add('opened');
      setState('open');
    }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    tierRef.current = reduced ? 'static' : '2d';
    if (reduced) setTier('static');
    else
      detectTier().then((t) => {
        tierRef.current = t;
        setTier(t);
      });
    const p = createMusicPlayer(wedding.music);
    window.__music = p;
    sfxRef.current = createSfx({ getContext: () => p.context(), shehnaiSrc: wedding.music.shehnai });
    setPlayer(p);
    const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 1200));
    // the opening video goes first (a phone's gate is its first frame), the rest when the page is idle
    if (!openedRef.current && html.classList.contains('video-gate')) videoPending.current = prepareVideo(videoUrl, refs.video);
    idle(() => {
      p.preload();
      sfxRef.current?.preload();
      preloadConfetti();
    });
    const detach = attachVisibilityPause(p);
    return () => {
      detach();
      if (videoUrl.current) URL.revokeObjectURL(videoUrl.current);
      p.destroy();
      tlRef.current?.kill();
      fxRef.current?.destroy?.();
    };
  }, []);

  const release = useCallback(() => {
    document.documentElement.classList.add('opened'); // unlocks scroll
    try {
      sessionStorage.setItem(OPENED_KEY, '1');
    } catch {
      /* private mode */
    }
  }, []);

  const finish = useCallback(() => {
    release();
    setState('open');
    worldRef?.current?.setOverride(null); // scroll drives the camera from here on
    worldRef?.current?.measure?.();
    if (ambientRef.current) {
      ScrollTrigger.create({
        trigger: '#hero',
        start: 'top top',
        end: 'bottom top',
        onLeave: () => ambientRef.current(false),
        onEnterBack: () => ambientRef.current(true),
      });
    }
    document.getElementById('hero')?.focus({ preventScroll: true });
  }, [release, worldRef]);

  const open = useCallback(() => {
    if (openedRef.current) return;
    openedRef.current = true;
    window.__openCount = (window.__openCount || 0) + 1;
    player?.unlock();
    navigator.vibrate?.(15);
    setState('opening');
    document.documentElement.classList.add('opening'); // a world that loads from now on starts on the couple's scene
    const t = tierRef.current;
    // phones (html.video-gate): the gate on screen *is* the opening video's first frame. A video still downloading gets
    // a moment more (the knock has already taken half a second); without it, the painted gate still pushes in.
    const gate = t !== 'static' && document.documentElement.classList.contains('video-gate');
    const pending = gate && !videoUrl.current ? videoPending.current : null;
    if (pending) Promise.race([pending, new Promise((r) => setTimeout(r, 1500))]).then(() => run(t, gate));
    else run(t, gate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player, finish, release, worldRef]);

  const run = (t, gate) => {
    const video = gate && videoUrl.current ? attachVideo(refs.video.current, videoUrl.current) : null;
    // the creak (+ shehnai) with the doors: in the video they start to swing about a second in
    if (video) setTimeout(() => sfxRef.current?.door(), 900);
    else sfxRef.current?.door();
    // the song jumps on the beat so its first verse lands as the camera reaches the couple
    player?.cue({ arriveIn: t === 'static' ? 0.8 : video ? VIDEO_ARRIVE : 3.9 });

    const hero = document.getElementById('hero');
    const cover = refs.cover.current;
    const el = {
      cover,
      coverStill: refs.still.current,
      coverCopy: cover ? [...cover.querySelectorAll('[data-cover-copy]')] : [],
      letterbox: [...document.querySelectorAll('.letterbox')],
      hero,
      heroLead: hero ? [...hero.querySelectorAll('[data-hero-lead]')] : [],
      heroMangal: hero?.querySelector('.hero-mangal svg') || hero?.querySelector('.hero-mangal--text'),
      heroPrincy: hero?.querySelector('.hero-name--princy'),
      heroParth: hero?.querySelector('.hero-name--parth'),
      heroAmp: hero?.querySelector('.hero-amp'),
      heroDetails: hero ? [...hero.querySelectorAll('[data-hero-detail]')] : [],
    };
    if (t === 'static') {
      tlRef.current = buildStaticOpening({ el, onDone: finish });
      return;
    }
    const world = worldRef?.current;
    let flat = false; // the painted-still opening: petals and glow in 2D, over the still
    const fx = {
      burst: () => {
        if (skippedRef.current) return; // skip means skip: no cannon over the invitation
        window.__burstCount = (window.__burstCount || 0) + 1;
        if (world && !flat) world.storm();
        else fxRef.current?.burst();
      },
      shower: (v) => world?.setShower(v),
      glow: (p) => fxRef.current?.glow(p),
      ambient: (on) => {
        window.__ambientOn = on;
        if (world) world.setAmbient(on ? 0.6 : 0.22);
        else fxRef.current?.ambient(on);
      },
    };
    ambientRef.current = fx.ambient;
    const fallback = () => {
      try {
        if (world && !gate) {
          window.__fxMode = '3d';
          tlRef.current = buildCinemaOpening({ world, el, fx, onDone: finish, onCoverGone: release });
          return;
        }
        // the painted gate pushes in; behind it the world (if any) waits on the couple's scene
        flat = true;
        if (world) {
          world.coverDrift = false;
          world.setDoor(1);
          world.setOverride(1);
        }
        fxRef.current = create2DFx({ canvas: refs.petals.current, goldCanvas: refs.gold.current, sealEl: null, glowEl: refs.glow.current });
        window.__fxMode = '2d';
        tlRef.current = buildStillsOpening({ el, fx, onDone: finish, onCoverGone: release });
      } catch (err) {
        console.warn('opening: falling back to static', err);
        tlRef.current = buildStaticOpening({ el, onDone: finish });
      }
    };
    if (video) {
      if (!world) fxRef.current = create2DFx({ canvas: refs.petals.current, goldCanvas: refs.gold.current, sealEl: null, glowEl: refs.glow.current });
      window.__fxMode = 'video';
      if (video.currentTime > 0) video.currentTime = 0;
      const tl = buildVideoOpening({ video, stage: refs.stage.current, world, el, fx, onDone: finish, onCoverGone: release });
      tlRef.current = tl;
      Promise.resolve(video.play()).catch((err) => {
        // the browser refused to play it: the painted gate pushes in instead
        console.warn('opening video: not playable, using the still opening', err);
        tl.kill();
        if (refs.stage.current) refs.stage.current.style.visibility = 'hidden';
        if (el.coverStill) el.coverStill.style.visibility = '';
        fallback();
      });
      return;
    }
    fallback();
  };

  // Replay a tap that landed on the cover before the app was listening (index.html head script).
  useEffect(() => {
    if (!player || !window.__pendingOpen || openedRef.current) return;
    window.__pendingOpen = false;
    document.documentElement.classList.remove('pending-open');
    open();
  }, [player, open]);

  // The brass knocker (user, 13 Nov: haveli gate): two knocks, then the doors swing. A swipe opens at once.
  const knocking = useRef(false);
  const [knocked, setKnocked] = useState(false);
  const knock = useCallback(() => {
    if (openedRef.current || knocking.current) return;
    knocking.current = true;
    player?.unlock(); // inside the tap
    sfxRef.current?.knock?.();
    navigator.vibrate?.([12, 80, 10]);
    setKnocked(true);
    if (tierRef.current === 'static') open();
    else setTimeout(open, 560);
  }, [player, open]);

  const skip = useCallback(() => {
    const tl = tlRef.current;
    if (!tl) return;
    skippedRef.current = true;
    tl.progress(1, false);
  }, []);

  return { refs, state, tier, player, sfx: sfxRef, open, knock, knocked, skip, fxRef };
}

/**
 * Download the opening video in the background (it must be fully local before the tap: a guest never waits for it).
 * Skipped on Data Saver and 2G. Mobile Safari won't buffer a <video> ahead of a play(), so it is fetched as a blob.
 */
function prepareVideo(urlRef, videoRef) {
  // html.video-gate (index.html) already rules out wide screens, reduced motion, Data Saver and the tests' off-switch
  if (/(^|-)2g$/.test(navigator.connection?.effectiveType || '')) return null;
  const probe = document.createElement('video');
  if (!probe.canPlayType('video/mp4; codecs="avc1.640028"')) return null;
  return fetch(VIDEO_SRC)
    .then((r) => (r.ok ? r.blob() : null))
    .then((blob) => {
      if (!blob) return;
      urlRef.current = URL.createObjectURL(blob);
      attachVideo(videoRef.current, urlRef.current);
    })
    .catch(() => {});
}

function attachVideo(video, url) {
  if (!video || !url) return null;
  video.muted = true; // React doesn't reliably render the muted attribute; autoplay needs it
  video.playsInline = true;
  if (video.src !== url) {
    video.src = url;
    video.load();
  }
  return video;
}
