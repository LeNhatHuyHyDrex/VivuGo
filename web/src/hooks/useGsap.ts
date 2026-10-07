import { useEffect, useRef, useCallback } from 'react';
import { gsap } from 'gsap';

interface GsapOptions {
  x?: number | string;
  y?: number | string;
  scale?: number | string;
  opacity?: number | string;
  rotation?: number | string;
  duration?: number;
  delay?: number;
  ease?: string;
  onComplete?: () => void;
  onStart?: () => void;
}

interface UseGsapReturn {
  ref: React.RefObject<HTMLElement>;
  play: () => void;
  pause: () => void;
  reverse: () => void;
  restart: () => void;
  kill: () => void;
  timeline: React.MutableRefObject<GSAPTimeline | null>;
}

export function useGsap(options: GsapOptions = {}): UseGsapReturn {
  const ref = useRef<HTMLElement>(null);
  const timeline = useRef<GSAPTimeline | null>(null);

  const play = useCallback(() => {
    if (timeline.current) {
      timeline.current.play();
    }
  }, []);

  const pause = useCallback(() => {
    if (timeline.current) {
      timeline.current.pause();
    }
  }, []);

  const reverse = useCallback(() => {
    if (timeline.current) {
      timeline.current.reverse();
    }
  }, []);

  const restart = useCallback(() => {
    if (timeline.current) {
      timeline.current.restart();
    }
  }, []);

  const kill = useCallback(() => {
    if (timeline.current) {
      timeline.current.kill();
      timeline.current = null;
    }
  }, []);

  useEffect(() => {
    if (!ref.current) return;

    const tl = gsap.timeline({
      paused: true,
      defaults: {
        ease: options.ease || 'power2.out',
        duration: options.duration || 0.5,
        delay: options.delay || 0,
      },
    });

    // Áp dụng các thuộc tính từ options
    const props: Record<string, any> = {};
    if (options.x !== undefined) props.x = options.x;
    if (options.y !== undefined) props.y = options.y;
    if (options.scale !== undefined) props.scale = options.scale;
    if (options.opacity !== undefined) props.opacity = options.opacity;
    if (options.rotation !== undefined) props.rotation = options.rotation;

    if (Object.keys(props).length > 0) {
      tl.to(ref.current, { ...props, onStart: options.onStart, onComplete: options.onComplete });
    }

    timeline.current = tl;

    return () => {
      if (tl) {
        tl.kill();
      }
    };
  }, [options]);

  return { ref, play, pause, reverse, restart, kill, timeline };
}

// Hiệu ứng hover mượt mà cho card
export function useGsapHover() {
  const ref = useRef<HTMLElement>(null);
  const timeline = useRef<GSAPTimeline | null>(null);

  const onEnter = useCallback(() => {
    if (!ref.current) return;

    timeline.current = gsap.timeline({
      defaults: { ease: 'power2.out', duration: 0.3 },
    });

    timeline.current
      .to(ref.current, {
        scale: 1.05,
        y: -5,
        boxShadow: '0 10px 25px rgba(0,0,0,0.15)',
      })
      .to(ref.current, {
        boxShadow: '0 15px 35px rgba(0,0,0,0.2)',
        duration: 0.2,
      });
  }, []);

  const onLeave = useCallback(() => {
    if (!ref.current || !timeline.current) return;

    timeline.current.kill();

    timeline.current = gsap.timeline({
      defaults: { ease: 'power2.out', duration: 0.3 },
    });

    timeline.current.to(ref.current, {
      scale: 1,
      y: 0,
      boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
    });
  }, []);

  useEffect(() => {
    return () => {
      if (timeline.current) {
        timeline.current.kill();
      }
    };
  }, []);

  return { ref, onEnter, onLeave };
}

// Hiệu ứng fade-in khi scroll vào view
export function useGsapScrollFadeIn(delay: number = 0) {
  const ref = useRef<HTMLElement>(null);
  const timeline = useRef<GSAPTimeline | null>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && ref.current) {
            timeline.current = gsap.timeline({
              defaults: { ease: 'power2.out', duration: 0.6 },
            });

            timeline.current
              .fromTo(
                ref.current,
                { opacity: 0, y: 20 },
                { opacity: 1, y: 0, delay, duration: 0.6 }
              );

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
      if (timeline.current) {
        timeline.current.kill();
      }
    };
  }, [delay]);

  return { ref };
}

// Hiệu ứng stagger cho danh sách items
export function useGsapStagger(items: HTMLElement[], options: GsapOptions = {}) {
  const timeline = useRef<GSAPTimeline | null>(null);

  const play = useCallback(() => {
    if (items.length === 0) return;

    timeline.current = gsap.timeline({
      defaults: {
        ease: options.ease || 'power2.out',
        duration: options.duration || 0.5,
        delay: options.delay || 0,
      },
    });

    timeline.current.fromTo(
      items,
      { opacity: 0, y: 20 },
      {
        opacity: 1,
        y: 0,
        stagger: 0.1,
        onComplete: options.onComplete,
        onStart: options.onStart,
      }
    );
  }, [items, options]);

  const kill = useCallback(() => {
    if (timeline.current) {
      timeline.current.kill();
      timeline.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (timeline.current) {
        timeline.current.kill();
      }
    };
  }, []);

  return { play, kill, timeline };
}

// Hiệu ứng loading spinner mượt mà
export function useGsapLoading() {
  const ref = useRef<HTMLElement>(null);
  const timeline = useRef<GSAPTimeline | null>(null);

  useEffect(() => {
    if (!ref.current) return;

    timeline.current = gsap.timeline({
      defaults: { ease: 'none', duration: 1 },
      repeat: -1,
    });

    timeline.current.to(ref.current, { rotation: 360 });

    return () => {
      if (timeline.current) {
        timeline.current.kill();
      }
    };
  }, []);

  return { ref };
}

// Hiệu ứng bounce cho notification
export function useGsapBounce() {
  const ref = useRef<HTMLElement>(null);
  const timeline = useRef<GSAPTimeline | null>(null);

  const bounce = useCallback(() => {
    if (!ref.current) return;

    timeline.current = gsap.timeline({
      defaults: { ease: 'bounce.out', duration: 0.5 },
    });

    timeline.current
      .to(ref.current, { y: -10, duration: 0.2 })
      .to(ref.current, { y: 0, duration: 0.3 });
  }, []);

  useEffect(() => {
    return () => {
      if (timeline.current) {
        timeline.current.kill();
      }
    };
  }, []);

  return { ref, bounce };
}

// Hiệu ứng slide-in từ bên trái
export function useGsapSlideInFromLeft(delay: number = 0) {
  const ref = useRef<HTMLElement>(null);
  const timeline = useRef<GSAPTimeline | null>(null);

  useEffect(() => {
    if (!ref.current) return;

    timeline.current = gsap.timeline({
      defaults: { ease: 'power2.out', duration: 0.5 },
    });

    timeline.current.fromTo(
      ref.current,
      { x: -50, opacity: 0 },
      { x: 0, opacity: 1, delay }
    );

    return () => {
      if (timeline.current) {
        timeline.current.kill();
      }
    };
  }, [delay]);

  return { ref };
}

// Hiệu ứng slide-in từ bên phải
export function useGsapSlideInFromRight(delay: number = 0) {
  const ref = useRef<HTMLElement>(null);
  const timeline = useRef<GSAPTimeline | null>(null);

  useEffect(() => {
    if (!ref.current) return;

    timeline.current = gsap.timeline({
      defaults: { ease: 'power2.out', duration: 0.5 },
    });

    timeline.current.fromTo(
      ref.current,
      { x: 50, opacity: 0 },
      { x: 0, opacity: 1, delay }
    );

    return () => {
      if (timeline.current) {
        timeline.current.kill();
      }
    };
  }, [delay]);

  return { ref };
}
