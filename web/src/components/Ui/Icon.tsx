import React from 'react';

interface IconProps {
  name: 'location' | 'restaurant' | 'hotel' | 'star' | 'heart' | string;
  size?: number | string;
  color?: string;
  className?: string;
  onClick?: () => void;
}

// Placeholder: Bạn thay thế bằng SVG từ Morphicons
const ICONS: Record<string, string> = {
  location: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`,
  restaurant: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="5" x2="6" y2="4"/><line x1="18" y1="5" x2="18" y2="4"/></svg>`,
  hotel: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12l2-2m0 0l2-2m-2 2l2 2m-2-2L3 12"/><path d="M12 2l2 2m-2 0l2 2m-2-2v10"/><path d="M7 12l2-2m0 0l2-2m-2 2l2 2m-2-2L7 12"/><path d="M17 12l2-2m0 0l2-2m-2 2l2 2m-2-2L17 12"/><path d="M12 17l2 2m-2 0l-2 2m2-2l-2-2"/></svg>`,
  star: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
  heart: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
};

const Icon: React.FC<IconProps> = ({
  name,
  size = 24,
  color = 'currentColor',
  className,
  onClick,
}) => {
  const svg = ICONS[name] || ICONS.location;

  return (
    <span
      className={className}
      onClick={onClick}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        color,
        cursor: onClick ? 'pointer' : 'default',
      }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
};

export default Icon;
