import { animate, engine, stagger, type JSAnimation, type TargetsParam } from 'animejs';
import { gsap } from 'gsap';

type AnimePresetOptions = Record<string, unknown>;

function anime(parameters: AnimePresetOptions): JSAnimation {
  const { targets, easing, ...options } = parameters;
  return animate(targets as TargetsParam, {
    ...options,
    ...(easing ? { ease: easing } : {}),
  } as Parameters<typeof animate>[1]);
}

// ============================================
// ANIME.JS PRESETS
// ============================================

export const animePresets = {
  // Hiệu ứng fade-in cơ bản
  fadeIn: (targets: any, duration: number = 500, delay: number = 0) => {
    return anime({
      targets,
      opacity: [0, 1],
      duration,
      delay,
      easing: 'easeOutCubic',
    });
  },

  // Hiệu ứng fade-in từ dưới lên
  fadeInUp: (targets: any, duration: number = 500, delay: number = 0) => {
    return anime({
      targets,
      opacity: [0, 1],
      translateY: [20, 0],
      duration,
      delay,
      easing: 'easeOutCubic',
    });
  },

  // Hiệu ứng fade-in từ trên xuống
  fadeInDown: (targets: any, duration: number = 500, delay: number = 0) => {
    return anime({
      targets,
      opacity: [0, 1],
      translateY: [-20, 0],
      duration,
      delay,
      easing: 'easeOutCubic',
    });
  },

  // Hiệu ứng fade-in từ trái sang
  fadeInLeft: (targets: any, duration: number = 500, delay: number = 0) => {
    return anime({
      targets,
      opacity: [0, 1],
      translateX: [-20, 0],
      duration,
      delay,
      easing: 'easeOutCubic',
    });
  },

  // Hiệu ứng fade-in từ phải sang
  fadeInRight: (targets: any, duration: number = 500, delay: number = 0) => {
    return anime({
      targets,
      opacity: [0, 1],
      translateX: [20, 0],
      duration,
      delay,
      easing: 'easeOutCubic',
    });
  },

  // Hiệu ứng scale
  scaleIn: (targets: any, duration: number = 500, delay: number = 0) => {
    return anime({
      targets,
      opacity: [0, 1],
      scale: [0.9, 1],
      duration,
      delay,
      easing: 'easeOutBack',
    });
  },

  // Hiệu ứng bounce
  bounce: (targets: any, duration: number = 500, delay: number = 0) => {
    return anime({
      targets,
      translateY: [0, -10, 0],
      duration,
      delay,
      easing: 'easeOutBounce',
    });
  },

  // Hiệu ứng shake
  shake: (targets: any, duration: number = 500, delay: number = 0) => {
    return anime({
      targets,
      translateX: [0, 5, -5, 5, -5, 0],
      duration,
      delay,
      easing: 'easeInOutSine',
    });
  },

  // Hiệu ứng pulse
  pulse: (targets: any, duration: number = 1000, delay: number = 0) => {
    return anime({
      targets,
      scale: [1, 1.05, 1],
      opacity: [1, 0.9, 1],
      duration,
      delay,
      loop: true,
      easing: 'easeInOutSine',
    });
  },

  // Hiệu ứng loading spinner
  loadingSpinner: (targets: any, duration: number = 1000) => {
    return anime({
      targets,
      rotate: [0, 360],
      duration,
      loop: true,
      easing: 'linear',
    });
  },

  // Hiệu ứng hover cho card
  hoverCard: {
    enter: (targets: any, duration: number = 300) => {
      return anime({
        targets,
        scale: [1, 1.05],
        translateY: [0, -5],
        boxShadow: ['0 4px 12px rgba(0,0,0,0.1)', '0 10px 25px rgba(0,0,0,0.15)'],
        duration,
        easing: 'easeOutQuad',
      });
    },
    leave: (targets: any, duration: number = 300) => {
      return anime({
        targets,
        scale: [1.05, 1],
        translateY: [-5, 0],
        boxShadow: ['0 10px 25px rgba(0,0,0,0.15)', '0 4px 12px rgba(0,0,0,0.1)'],
        duration,
        easing: 'easeOutQuad',
      });
    },
  },

  // Hiệu ứng stagger cho danh sách
  stagger: (targets: any, delay: number = 100, duration: number = 500) => {
    return anime({
      targets,
      opacity: [0, 1],
      translateY: [20, 0],
      duration,
      delay: stagger(delay),
      easing: 'easeOutCubic',
    });
  },

  // Hiệu ứng typewriter
  typewriter: (targets: any, text: string, duration: number = 1000, delay: number = 0) => {
    return anime({
      targets,
      textContent: [ '', text ],
      duration,
      delay,
      easing: 'easeInOutSine',
    });
  },
};

// ============================================
// GSAP PRESETS
// ============================================

export const gsapPresets = {
  // Hiệu ứng fade-in cơ bản
  fadeIn: (targets: any, duration: number = 0.5, delay: number = 0) => {
    return gsap.fromTo(targets, {
      opacity: 0,
    }, {
      opacity: 1,
      duration,
      delay,
      ease: 'power2.out',
    });
  },

  // Hiệu ứng fade-in từ dưới lên
  fadeInUp: (targets: any, duration: number = 0.5, delay: number = 0) => {
    return gsap.fromTo(targets, {
      opacity: 0,
      y: 20,
    }, {
      opacity: 1,
      y: 0,
      duration,
      delay,
      ease: 'power2.out',
    });
  },

  // Hiệu ứng fade-in từ trên xuống
  fadeInDown: (targets: any, duration: number = 0.5, delay: number = 0) => {
    return gsap.fromTo(targets, {
      opacity: 0,
      y: -20,
    }, {
      opacity: 1,
      y: 0,
      duration,
      delay,
      ease: 'power2.out',
    });
  },

  // Hiệu ứng fade-in từ trái sang
  fadeInLeft: (targets: any, duration: number = 0.5, delay: number = 0) => {
    return gsap.fromTo(targets, {
      opacity: 0,
      x: -20,
    }, {
      opacity: 1,
      x: 0,
      duration,
      delay,
      ease: 'power2.out',
    });
  },

  // Hiệu ứng fade-in từ phải sang
  fadeInRight: (targets: any, duration: number = 0.5, delay: number = 0) => {
    return gsap.fromTo(targets, {
      opacity: 0,
      x: 20,
    }, {
      opacity: 1,
      x: 0,
      duration,
      delay,
      ease: 'power2.out',
    });
  },

  // Hiệu ứng scale
  scaleIn: (targets: any, duration: number = 0.5, delay: number = 0) => {
    return gsap.fromTo(targets, {
      opacity: 0,
      scale: 0.9,
    }, {
      opacity: 1,
      scale: 1,
      duration,
      delay,
      ease: 'back.out(1.7)',
    });
  },

  // Hiệu ứng bounce
  bounce: (targets: any, duration: number = 0.5, delay: number = 0) => {
    return gsap.to(targets, {
      y: -10,
      duration: duration / 2,
      ease: 'power2.out',
      yoyo: true,
      repeat: 1,
      delay,
    });
  },

  // Hiệu ứng shake
  shake: (targets: any, duration: number = 0.5, delay: number = 0) => {
    return gsap.to(targets, {
      x: 5,
      duration: duration / 5,
      ease: 'sine.inOut',
      yoyo: true,
      repeat: 4,
      delay,
    });
  },

  // Hiệu ứng pulse
  pulse: (targets: any, duration: number = 1, delay: number = 0) => {
    return gsap.to(targets, {
      scale: 1.05,
      opacity: 0.9,
      duration,
      delay,
      yoyo: true,
      repeat: -1,
      ease: 'sine.inOut',
    });
  },

  // Hiệu ứng loading spinner
  loadingSpinner: (targets: any, duration: number = 1) => {
    return gsap.to(targets, {
      rotation: 360,
      duration,
      repeat: -1,
      ease: 'none',
    });
  },

  // Hiệu ứng hover cho card
  hoverCard: {
    enter: (targets: any, duration: number = 0.3) => {
      return gsap.to(targets, {
        scale: 1.05,
        y: -5,
        boxShadow: '0 10px 25px rgba(0,0,0,0.15)',
        duration,
        ease: 'power2.out',
      });
    },
    leave: (targets: any, duration: number = 0.3) => {
      return gsap.to(targets, {
        scale: 1,
        y: 0,
        boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
        duration,
        ease: 'power2.out',
      });
    },
  },

  // Hiệu ứng stagger cho danh sách
  stagger: (targets: any, delay: number = 0.1, duration: number = 0.5) => {
    return gsap.fromTo(targets, {
      opacity: 0,
      y: 20,
    }, {
      opacity: 1,
      y: 0,
      duration,
      stagger: delay,
      ease: 'power2.out',
    });
  },

  // Hiệu ứng marquee
  marquee: (targets: any, duration: number = 60, direction: 'left' | 'right' = 'left') => {
    const distance = direction === 'left' ? '-50%' : '50%';
    return gsap.to(targets, {
      x: distance,
      duration,
      repeat: -1,
      ease: 'none',
    });
  },

  // Hiệu ứng scroll-triggered animations
  scrollFadeIn: (targets: any, delay: number = 0) => {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          gsap.fromTo(targets, {
            opacity: 0,
            y: 20,
          }, {
            opacity: 1,
            y: 0,
            duration: 0.6,
            delay,
            ease: 'power2.out',
          });
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1 });

    if (targets instanceof Element) {
      observer.observe(targets);
    } else if (Array.isArray(targets)) {
      targets.forEach((target) => {
        if (target instanceof Element) {
          observer.observe(target);
        }
      });
    }

    return observer;
  },
};

// ============================================
// ANIMATION UTILITIES
// ============================================

export const animationUtils = {
  // Kiểm tra xem có thể chạy animation không
  canAnimate: () => {
    // Kiểm tra reduced motion
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    return !mediaQuery.matches;
  },

  // Tắt tất cả animations
  disableAnimations: () => {
    engine.pause();
    gsap.globalTimeline.pause();
  },

  // Bật tất cả animations
  enableAnimations: () => {
    engine.resume();
    gsap.globalTimeline.play();
  },

  // Xóa tất cả animations
  clearAllAnimations: () => {
    engine.pause();
    gsap.killAll();
  },

  // Tạo animation dựa trên loại
  createAnimation: (
    type: 'anime' | 'gsap' | 'both',
    preset: keyof typeof animePresets | keyof typeof gsapPresets,
    targets: any,
    options: any = {}
  ) => {
    const animations: any[] = [];

    if (type === 'anime' || type === 'both') {
      const animePreset = (animePresets as any)[preset];
      if (animePreset) {
        const anim = animePreset(targets, options.duration, options.delay);
        animations.push(anim);
      }
    }

    if (type === 'gsap' || type === 'both') {
      const gsapPreset = (gsapPresets as any)[preset];
      if (gsapPreset) {
        const anim = gsapPreset(targets, options.duration, options.delay);
        animations.push(anim);
      }
    }

    return animations;
  },
};

export default {
  anime: animePresets,
  gsap: gsapPresets,
  utils: animationUtils,
};
