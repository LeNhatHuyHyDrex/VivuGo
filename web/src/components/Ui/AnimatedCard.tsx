import React, { useRef, useState, useEffect } from 'react';
import { useGsapHover } from '../../hooks/useGsap';
import { useHoverAnime } from '../../hooks/useAnime';

interface AnimatedCardProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  animationType?: 'gsap' | 'anime' | 'both';
  onClick?: () => void;
  disabled?: boolean;
}

const AnimatedCard: React.FC<AnimatedCardProps> = ({
  children,
  className = '',
  style = {},
  animationType = 'gsap',
  onClick,
  disabled = false,
}) => {
  const [useGsap, setUseGsap] = useState(animationType === 'gsap' || animationType === 'both');
  const [useAnime, setUseAnime] = useState(animationType === 'anime' || animationType === 'both');

  const gsapHover = useGsapHover();
  const animeHover = useHoverAnime();
  const cardRef = useRef<HTMLElement>(null);

  // Đồng bộ refs
  useEffect(() => {
    if (useGsap && gsapHover.ref) {
      gsapHover.ref.current = cardRef.current;
    }
    if (useAnime && animeHover.ref) {
      animeHover.ref.current = cardRef.current;
    }
  }, [useGsap, useAnime, gsapHover.ref, animeHover.ref]);

  const handleMouseEnter = () => {
    if (disabled) return;
    if (useGsap) gsapHover.onEnter();
    if (useAnime) animeHover.startHover();
  };

  const handleMouseLeave = () => {
    if (disabled) return;
    if (useGsap) gsapHover.onLeave();
    if (useAnime) animeHover.endHover();
  };

  const handleClick = () => {
    if (disabled || !onClick) return;
    onClick();
  };

  return (
    <div
      ref={cardRef as React.RefObject<HTMLDivElement>}
      className={`animated-card ${className}`}
      style={{
        transition: 'all 0.3s ease',
        cursor: onClick && !disabled ? 'pointer' : 'default',
        ...style,
      }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={handleClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick && !disabled ? 0 : undefined}
      onKeyPress={(e) => {
        if (onClick && !disabled && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
    >
      {children}
    </div>
  );
};

export default AnimatedCard;
