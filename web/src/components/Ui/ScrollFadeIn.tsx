import React, { useRef } from 'react';
import { useGsapScrollFadeIn } from '../../hooks/useGsap';
import { useScrollFadeIn } from '../../hooks/useAnime';

interface ScrollFadeInProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  animationType?: 'gsap' | 'anime' | 'both';
  delay?: number;
}

const ScrollFadeIn: React.FC<ScrollFadeInProps> = ({
  children,
  className = '',
  style = {},
  animationType = 'gsap',
  delay = 0,
}) => {
  const [useGsap, setUseGsap] = React.useState(animationType === 'gsap' || animationType === 'both');
  const [useAnime, setUseAnime] = React.useState(animationType === 'anime' || animationType === 'both');

  const gsapFadeIn = useGsapScrollFadeIn(delay);
  const animeFadeIn = useScrollFadeIn(delay);
  const containerRef = useRef<HTMLElement>(null);

  // Đồng bộ refs
  React.useEffect(() => {
    if (useGsap && gsapFadeIn.ref) {
      gsapFadeIn.ref.current = containerRef.current;
    }
    if (useAnime && animeFadeIn.ref) {
      animeFadeIn.ref.current = containerRef.current;
    }
  }, [useGsap, useAnime, gsapFadeIn.ref, animeFadeIn.ref]);

  return (
    <div
      ref={containerRef as React.RefObject<HTMLDivElement>}
      className={`scroll-fade-in ${className}`}
      style={{
        opacity: 0,
        transform: 'translateY(20px)',
        ...style,
      }}
    >
      {children}
    </div>
  );
};

export default ScrollFadeIn;
