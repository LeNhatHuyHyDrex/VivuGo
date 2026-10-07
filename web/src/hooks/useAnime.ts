import { useEffect, useRef, useCallback } from 'react';
import * as anime from 'animejs';

interface AnimeOptions {
  targets: any;
  translateX?: number | string;
  translateY?: number | string;
  scale?: number | string;
  opacity?: number | string;
  rotate?: number | string;
  duration?: number;
  delay?: number;
  easing?: string;
  loop?: boolean;
  direction?: 'normal' | 'reverse' | 'alternate';
  autocomplete?: boolean;
  begin?: () => void;
  complete?: () => void;
}

interface UseAnimeReturn {
  ref: React.RefObject<HTMLElement>;
  play: () => void;
  pause: () => void;
  reverse: () => void;
  restart: () => void;
  animation: React.MutableRefObject<anime.AnimeInstance | null>;
}

export function useAnime(options: AnimeOptions): UseAnimeReturn {
  const ref = useRef<HTMLElement>(null);
  const animation = useRef<anime.AnimeInstance | null>(null);

  const play = useCallback(() => {
    if (animation.current) {
      animation.current.play();
    }
  }, []);

  const pause = useCallback(() => {
    if (animation.current) {
      animation.current.pause();
    }
  }, []);

  const reverse = useCallback(() => {
    if (animation.current) {
      animation.current.reverse();
      animation.current.play();
    }
  }, []);

  const restart = useCallback(() => {
    if (animation.current) {
      animation.current.restart();
    }
  }, []);

  useEffect(() => {
    if (!ref.current) return;

    animation.current = anime({
      targets: ref.current,
      ...options,
    });

    return () => {
      if (animation.current) {
        animation.current.pause();
      }
    };
  }, [options]);

  return { ref, play, pause, reverse, restart, animation };
}

// Hiệu ứng hover cho card
export function useHoverAnime() {
  const ref = useRef<HTMLElement>(null);
  const animation = useRef<anime.AnimeInstance | null>(null);

  const startHover = useCallback(() => {
    if (!ref.current) return;

    animation.current = anime({
      targets: ref.current,
      scale: 1.05,
      translateY: -5,
      boxShadow: '0 10px 25px rgba(0,0,0,0.15)',
      duration: 300,
      easing: 'easeOutQuad',
    });
  }, []);

  const endHover = useCallback(() => {
    if (!ref.current) return;

    animation.current = anime({
      targets: ref.current,
      scale: 1,
      translateY: 0,
      boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
      duration: 300,
      easing: 'easeOutQuad',
    });
  }, []);

  return { ref, startHover, endHover };
}

// Hiệu ứng fade-in khi scroll vào view
export function useScrollFadeIn(delay: number = 0) {
  const ref = useRef<HTMLElement>(null);
  const animation = useRef<anime.AnimeInstance | null>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && ref.current) {
            animation.current = anime({
              targets: ref.current,
              opacity: [0, 1],
              translateY: [20, 0],
              duration: 600,
              delay,
              easing: 'easeOutCubic',
            });
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 }
    );

    if (ref.current) {
      observer.observe(ref.current);
    }

    return () => {
      if (ref.current) {
        observer.unobserve(ref.current);
      }
      if (animation.current) {
        animation.current.pause();
      }
    };
  }, [delay]);

  return { ref };
}

// Hiệu ứng loading spinner
export function useLoadingSpinner() {
  const ref = useRef<HTMLElement>(null);
  const animation = useRef<anime.AnimeInstance | null>(null);

  useEffect(() => {
    if (!ref.current) return;

    animation.current = anime({
      targets: ref.current,
      rotate: [0, 360],
      duration: 1000,
      loop: true,
      easing: 'linear',
    });

    return () => {
      if (animation.current) {
        animation.current.pause();
      }
    };
  }, []);

  return { ref };
}

// Hiệu ứng pulse cho button
export function usePulseEffect() {
  const ref = useRef<HTMLElement>(null);
  const animation = useRef<anime.AnimeInstance | null>(null);

  const startPulse = useCallback(() => {
    if (!ref.current) return;

    animation.current = anime({
      targets: ref.current,
      scale: [1, 1.05, 1],
      opacity: [1, 0.9, 1],
      duration: 1000,
      loop: true,
      easing: 'easeInOutSine',
    });
  }, []);

  const stopPulse = useCallback(() => {
    if (animation.current) {
      animation.current.pause();
      if (ref.current) {
        anime.set(ref.current, { scale: 1, opacity: 1 });
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      if (animation.current) {
        animation.current.pause();
      }
    };
  }, []);

  return { ref, startPulse, stopPulse };
}
