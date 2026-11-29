import { useEffect, useRef, useState } from 'react';

/**
 * Owns the cinema world's lifecycle: lazy-loads Three.js for 'high' / 'lite' tiers, pauses when hidden,
 * and falls back to a pre-rendered still (html.stills) if the world can't run. Sets html.cinema once the
 * first frame is ready.
 *
 * Camera (user, 12 Nov): the only camera move is the opening — closed doors → doors open → fly into the
 * mandap. After that the camera holds on the mandap and the sections scroll over it.
 */
export function useCinema(tier, worldRef) {
  const canvasRef = useRef(null);
  const [ready, setReady] = useState(false);

  // For every tier, 3D or stills (user, 29 Nov: "when I reach the home screen it becomes blur / low opacity" — the stills
  // page had a fixed 72 % veil over the hero): the names on the arch fade as soon as the guest starts scrolling, and
  // past the hero an ivory veil settles over the scene so every section reads cleanly. At the hero it is clear.
  useEffect(() => {
    const html = document.documentElement;
    const onScroll = () => {
      const vh = window.innerHeight;
      html.style.setProperty('--nv', String(Math.max(0, 1 - window.scrollY / (vh * 0.22))));
      html.style.setProperty('--veil', String(Math.min(1, Math.max(0, (window.scrollY - vh * 0.35) / (vh * 0.5)))));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!tier) return undefined;
    const html = document.documentElement;
    if (tier !== 'high' && tier !== 'lite') {
      html.classList.add('stills');
      return undefined;
    }
    let cancelled = false;
    let cleanup = () => {};
    const canvas = canvasRef.current;
    import('./World.js')
      .then(({ createWorld }) => createWorld(canvas, { tier, ganeshUrl: '/img/ganesh.webp' }))
      .then((world) => {
        if (cancelled) return world.destroy();
        worldRef.current = world;
        window.__world = world;
        const opened = html.classList.contains('opened');
        // the guest already tapped (a painted-gate opening is under way while this loaded): wait on the couple's scene
        const inside = opened || html.classList.contains('opening');
        // already opened this session → land straight on the couple's scene (no fly-in from the doors)
        world.setOverride(inside ? 1 : 0);
        if (opened) world.setOverride(null);
        world.setDoor(inside ? 1 : 0);
        world.setAmbient(inside ? 0.5 : 0.28); // a few petals drift past the doors while the guest reads the cover
        if (inside) world.setShower(1); // the gods' flower shower over the couple
        if (!inside) world.coverDrift = true;

        // tap anywhere on the page (not on a control) → petals burst from that spot
        const onTap = (e) => {
          if (!html.classList.contains('opened')) return;
          if (e.target.closest?.('a, button, iframe, input, .cover, .arch-panel, .scratch')) return;
          world.tapBurst(e.clientX, e.clientY);
          navigator.vibrate?.(8);
        };
        window.addEventListener('pointerdown', onTap, { passive: true });
        // a section celebrates (e.g. the date fully revealed): petals burst from the given points
        const onCelebrate = (e) => (e.detail?.points || []).forEach(([x, y], i) => setTimeout(() => world.tapBurst(x, y), i * 140));
        window.addEventListener('kk-celebrate', onCelebrate);

        const onVis = () => world.setPaused(document.hidden);
        document.addEventListener('visibilitychange', onVis);
        world.onContextLost(() => {
          html.classList.remove('cinema');
          html.classList.add('stills');
          worldRef.current = null;
        });
        requestAnimationFrame(() => {
          html.classList.add('cinema');
          setReady(true);
        });
        cleanup = () => {
          window.removeEventListener('pointerdown', onTap);
          window.removeEventListener('kk-celebrate', onCelebrate);
          document.removeEventListener('visibilitychange', onVis);
          world.destroy();
        };
        return undefined;
      })
      .catch((err) => {
        console.warn('cinema world unavailable — using stills', err);
        html.classList.add('stills');
      });
    return () => {
      cancelled = true;
      cleanup();
    };
  }, [tier]);

  return { canvasRef, worldRef, ready };
}
