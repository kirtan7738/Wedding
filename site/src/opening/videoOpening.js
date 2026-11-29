import { gsap } from 'gsap';
import { heroIn } from './cinemaTimeline.js';

/**
 * The video opening (user, 29 Nov): one 8.5 s painted clip made in Google Flow (Omni 1.2 Flash, first frame = the gate,
 * last frame = the couple's scene) replaces the doors-and-flight on phones (html.video-gate).
 * There is only one gate (user, 29 Nov: "2 gates … doesn't look great"): on a phone the gate the guest looks at is the
 * video's own first frame (the cover still, cover-fit), so the tap just sets it moving — the video swaps in on the very
 * same picture, fitted the same way, and over the clip eases from that cover-fit back to the width-fit the live 3D scene
 * uses, so its last frame lies exactly on the live couple's scene (the strips this opens sit under the letterbox bars).
 * Video seconds:
 *   0.0  the video replaces the still (same frame), letterbox bars close, the cover's words lift away
 *   0.6  behind the (opaque) video the world jumps to the couple's scene, ready for the hand-over
 *   ~1.3 the doors swing (the creak is timed by useOpening) · 4.9–6.3 warm light covers the pass through the doorway
 *   8.0  the camera has settled on the couple: the first sung line lands, the video dissolves into the live scene,
 *        the gods start pouring their flowers, the heading writes itself in, the bars open.
 * Everything during the video follows the video's own clock (a stall can't push the hand-over off the picture);
 * a stall of more than 1.5 s (reported or not), an error, Skip, or 6 s past the expected landing lands at once.
 */
export const VIDEO_SRC = '/video/opening.mp4';
export const VIDEO_ARRIVE = 8.0; // video time at which the camera has settled on the couple

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function buildVideoOpening({ video, stage, world, el, fx, onCoverGone, onDone }) {
  gsap.ticker.lagSmoothing(1200, 33);
  const glow = stage.querySelector('.opening-stage-glow');
  // cover-fit (how the still fills the screen) → width-fit (how the live 3D scene frames the same view)
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const contain = Math.min(vw / 9, vh / 16); // px per video unit when the 9:16 frame is contained
  const cover = Math.max(vw / 9, vh / 16) / contain;
  const width = vw / 9 / contain;
  const fit = (t) => width + (cover - width) * (1 - smooth(1.5, VIDEO_ARRIVE, t));
  video.style.transform = `scale(${cover})`;
  let shown = false;
  const show = () => {
    if (shown) return;
    shown = true;
    gsap.set(stage, { autoAlpha: 1 });
    if (el.coverStill) gsap.set(el.coverStill, { autoAlpha: 0 });
  };
  // the first frame is on screen: whichever says so first (a rewind can drop readyState after 'loadeddata' has fired)
  if (video.readyState >= 2) show();
  else {
    for (const ev of ['loadeddata', 'seeked', 'playing']) video.addEventListener(ev, show, { once: true });
    video.requestVideoFrameCallback?.(show);
  }
  const intro = gsap.timeline();
  if (el.letterbox?.length) intro.fromTo(el.letterbox, { scaleY: 0 }, { scaleY: 1, duration: 0.7, ease: 'power3.out' }, 0);
  if (el.coverCopy?.length) intro.to(el.coverCopy, { autoAlpha: 0, y: -14, filter: 'blur(6px)', duration: 0.5, stagger: 0.05, ease: 'power2.in' }, 0);
  intro.call(
    () => {
      // hidden behind the video: the couple's scene, doors open, the gods' streams held back until the hand-over
      if (world) {
        world.coverDrift = false;
        world.setPour?.(0);
        world.setDoor(1);
        world.setOverride(1);
      }
      if (el.cover) gsap.set(el.cover, { autoAlpha: 0 });
    },
    null,
    0.6,
  );

  let outro = null;
  let stallTimer = 0;
  let raf = 0;
  const started = performance.now();
  let lastT = -1;
  let lastMove = started;
  const watch = (now) => {
    const t = video.currentTime;
    video.style.transform = `scale(${fit(t)})`;
    if (glow) glow.style.opacity = String(0.6 * smooth(4.9, 5.5, t) * (1 - smooth(5.8, 6.3, t)));
    if (t >= VIDEO_ARRIVE) return land();
    // a frozen video that never says so (no 'waiting', no 'error'): don't keep the guest at the gate
    if (t !== lastT) {
      lastT = t;
      lastMove = now;
    } else if (now - lastMove > 1500) return land();
    if (now - started > (VIDEO_ARRIVE + 6) * 1000) return land();
    raf = requestAnimationFrame(watch);
  };
  raf = requestAnimationFrame(watch);
  const onWaiting = () => {
    clearTimeout(stallTimer);
    stallTimer = setTimeout(land, 1500);
  };
  const onPlaying = () => clearTimeout(stallTimer);
  video.addEventListener('waiting', onWaiting);
  video.addEventListener('playing', onPlaying);
  video.addEventListener('ended', land);
  video.addEventListener('error', land);

  const detach = () => {
    cancelAnimationFrame(raf);
    clearTimeout(stallTimer);
    video.removeEventListener('waiting', onWaiting);
    video.removeEventListener('playing', onPlaying);
    video.removeEventListener('ended', land);
    video.removeEventListener('error', land);
  };

  function land() {
    if (outro) return;
    detach();
    intro.progress(1); // a very early landing (stall / skip) still leaves the bars, words and world where they belong
    show();
    video.style.transform = `scale(${width})`;
    if (glow) glow.style.opacity = '0';
    onCoverGone?.();
    const pour = { p: 0 };
    outro = gsap.timeline({
      onComplete: () => {
        gsap.ticker.lagSmoothing(500, 33);
        video.pause();
      },
    });
    outro.to(stage, { autoAlpha: 0, duration: 0.7, ease: 'power1.inOut' }, 0);
    outro.call(() => fx.shower?.(1), null, 0.1);
    if (world?.setPour) outro.to(pour, { p: 1, duration: 1.6, ease: 'power1.inOut', onUpdate: () => world.setPour(pour.p) }, 0.3);
    heroIn(outro, el, 0.6);
    if (el.letterbox?.length) outro.to(el.letterbox, { scaleY: 0, duration: 1.0, ease: 'power3.inOut' }, 0.9);
    outro.call(() => fx.ambient(true), null, 2.0);
    outro.call(() => onDone?.(), null, 2.3);
  }

  return {
    /** Skip: progress(1) lands now and finishes the hand-over at once. */
    progress(p) {
      if (p < 1) return;
      land();
      outro.progress(1);
    },
    kill() {
      detach();
      intro.kill();
      outro?.kill();
    },
  };
}
