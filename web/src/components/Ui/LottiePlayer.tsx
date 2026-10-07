import React, { useEffect, useRef, useState } from 'react';
import lottie from 'lottie-web';

interface LottiePlayerProps {
  src?: string; // Path to JSON file (e.g., "/animations/loading-circle.json")
  animationData?: any; // Lottie JSON object (inline)
  loop?: boolean;
  autoplay?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

const LottiePlayer: React.FC<LottiePlayerProps> = ({
  src,
  animationData,
  loop = true,
  autoplay = true,
  className,
  style,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [loadedData, setLoadedData] = useState<any>(animationData);

  useEffect(() => {
    if (src && !animationData) {
      fetch(src)
        .then((res) => res.json())
        .then(setLoadedData)
        .catch(console.error);
    }
  }, [src, animationData]);

  useEffect(() => {
    if (!containerRef.current || !loadedData) return;

    const anim = lottie.loadAnimation({
      container: containerRef.current,
      animationData: loadedData,
      renderer: 'svg',
      loop,
      autoplay,
    });

    return () => anim.destroy();
  }, [loadedData, loop, autoplay]);

  return (
    <div
      ref={containerRef}
      className={className}
      style={{ width: '100%', height: '100%', ...style }}
    />
  );
};

export default LottiePlayer;
