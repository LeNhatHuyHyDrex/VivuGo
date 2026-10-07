'use client';

import React from 'react';
import { cn } from '@/lib/utils';


export interface RouteStop {
  id?: string;
  name: string;
  detail?: string;
  time?: string;
  modeToNext?: 'walk' | 'motorbike' | 'car' | 'boat';
  durationToNext?: string;
  distanceToNext?: string;
  isCompleted?: boolean;
  isActive?: boolean;
}

interface RouteRibbonProps {
  stops: RouteStop[];
  orientation?: 'horizontal' | 'vertical';
  variant?: 'full' | 'compact' | 'hero';
  className?: string;
  onStopClick?: (index: number) => void;
}

export function RouteRibbon({
  stops,
  orientation = 'horizontal',
  variant = 'full',
  className,
  onStopClick,
}: RouteRibbonProps) {
  if (!stops || stops.length === 0) return null;

  // Mode transport icons
  const renderModeIcon = (mode?: string) => {
    switch (mode) {
      case 'walk':
        return (
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M13 4a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z"/>
            <path d="m9 20 3-6-3-3v-5h4l2 4 3 2"/>
            <path d="m6 17 3-3"/>
          </svg>
        );
      case 'motorbike':
        return (
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="5.5" cy="17.5" r="3.5"/>
            <circle cx="18.5" cy="17.5" r="3.5"/>
            <path d="M15 6h-5l-3 6.5h8"/>
            <path d="M19 17.5 14.5 9l-4.5 4"/>
          </svg>
        );
      case 'car':
        return (
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.5 2.8C2.1 11.2 2 11.6 2 12v4c0 .6.4 1 1 1h2"/>
            <circle cx="7" cy="17" r="2"/>
            <path d="M9 17h6"/>
            <circle cx="17" cy="17" r="2"/>
          </svg>
        );
      case 'boat':
        return (
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 21c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1 .6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>
            <path d="M19.38 20A11.6 11.6 0 0 0 21 14l-9-4-9 4c0 2.9.94 5.34 2.81 7.76"/>
            <path d="M19 13V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6"/>
            <path d="M12 10V2"/>
          </svg>
        );
      default:
        return (
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="2"/>
            <path d="M12 2v4"/>
            <path d="M12 18v4"/>
          </svg>
        );
    }
  };

  /* Compact Mode (used in destination & trip cards) */
  if (variant === 'compact') {
    return (
      <div
        className={cn('flex items-center gap-1.5 text-xs text-vivugo-neutral-700 overflow-x-auto py-1', className)}
        role="group"
        aria-label="Tuyến đường di chuyển"
      >
        {stops.map((stop, index) => (
          <React.Fragment key={stop.id || index}>
            <span className="inline-flex items-center gap-1 font-medium whitespace-nowrap">
              <span className="w-1.5 h-1.5 rounded-full bg-vivugo-indigo" aria-hidden="true" />
              <span>{stop.name}</span>
            </span>
            {index < stops.length - 1 && (
              <span className="flex items-center gap-1 text-vivugo-sky-500 shrink-0" aria-hidden="true">
                <span className="w-4 h-[2px] bg-gradient-to-r from-vivugo-indigo to-vivugo-sky-400 rounded-full" />
                <span className="text-[10px]">→</span>
              </span>
            )}
          </React.Fragment>
        ))}
      </div>
    );
  }

  /* Horizontal Hero / Sequence Mode */
  if (orientation === 'horizontal') {
    return (
      <div
        className={cn('w-full', className)}
        role="group"
        aria-label="Lộ trình chuyến đi — Route Ribbon"
      >
        <div className="relative flex items-center justify-between gap-2 overflow-x-auto pb-3 pt-2">
          {/* Continuous gradient route ribbon line behind nodes */}
          <div
            className="absolute left-6 right-6 top-[22px] h-[3px] bg-gradient-to-r from-vivugo-indigo via-vivugo-purple-500 to-vivugo-sky-400 rounded-full z-0 opacity-80"
            aria-hidden="true"
          />

          {stops.map((stop, index) => {
            const isLast = index === stops.length - 1;
            return (
              <div
                key={stop.id || index}
                className="relative z-10 flex flex-col items-center min-w-[100px] sm:min-w-[120px] text-center group cursor-default"
                onClick={onStopClick ? () => onStopClick(index) : undefined}
              >
                {/* Node indicator */}
                <div
                  className={cn(
                    'w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs transition-all duration-200 border-2',
                    stop.isActive
                      ? 'bg-vivugo-indigo text-white border-white ring-4 ring-vivugo-indigo/25 scale-110 shadow-md'
                      : stop.isCompleted
                      ? 'bg-vivugo-mint-500 text-white border-white shadow-sm'
                      : 'bg-white text-vivugo-neutral-900 border-vivugo-neutral-200 hover:border-vivugo-indigo hover:text-vivugo-indigo'
                  )}
                  aria-current={stop.isActive ? 'step' : undefined}
                >
                  {stop.isCompleted ? (
                    <span aria-hidden="true">✓</span>
                  ) : (
                    <span>{index + 1}</span>
                  )}
                </div>

                {/* Stop Info */}
                <div className="mt-2.5 max-w-[130px]">
                  <p className="text-xs font-semibold text-vivugo-neutral-900 line-clamp-1 group-hover:text-vivugo-indigo transition-colors">
                    {stop.name}
                  </p>
                  {stop.time && (
                    <p className="text-[11px] text-vivugo-neutral-500 mt-0.5">
                      {stop.time}
                    </p>
                  )}
                </div>

                {/* Travel leg badge between stops */}
                {!isLast && stop.durationToNext && (
                  <div
                    className="absolute -right-4 top-[10px] hidden sm:flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/95 border border-vivugo-sky-200 text-[10px] font-medium text-vivugo-sky-700 shadow-sm z-20 backdrop-blur-sm"
                    title={`Di chuyển: ${stop.durationToNext}`}
                  >
                    {renderModeIcon(stop.modeToNext)}
                    <span>{stop.durationToNext}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  /* Vertical Mode (for Itinerary Timelines) */
  return (
    <div
      className={cn('relative pl-8 space-y-6', className)}
      role="list"
      aria-label="Dòng thời gian chuyến đi — Route Ribbon"
    >
      {/* Vertical Route Ribbon line */}
      <div
        className="absolute left-[15px] top-4 bottom-4 w-[3px] bg-gradient-to-b from-vivugo-indigo via-vivugo-purple-500 to-vivugo-sky-400 rounded-full opacity-80"
        aria-hidden="true"
      />

      {stops.map((stop, index) => {
        const isLast = index === stops.length - 1;
        return (
          <div
            key={stop.id || index}
            className="relative"
            role="listitem"
          >
            {/* Step node indicator */}
            <div
              className={cn(
                'absolute -left-[31px] top-1.5 w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs border-2 bg-white transition-all shadow-sm',
                stop.isActive
                  ? 'border-vivugo-indigo bg-vivugo-indigo text-white ring-4 ring-vivugo-indigo/20'
                  : 'border-vivugo-neutral-300 text-vivugo-neutral-700'
              )}
              aria-hidden="true"
            >
              {index + 1}
            </div>

            {/* Stop content */}
            <div className="bg-white rounded-xl p-4 border border-vivugo-neutral-200 shadow-sm hover:border-vivugo-indigo/40 transition-colors">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="font-semibold text-vivugo-neutral-900 text-base">
                  {stop.name}
                </h4>
                {stop.time && (
                  <span className="text-xs font-medium text-vivugo-neutral-500">
                    {stop.time}
                  </span>
                )}
              </div>
              {stop.detail && (
                <p className="mt-1 text-sm text-vivugo-neutral-700">
                  {stop.detail}
                </p>
              )}
            </div>

            {/* Segment transition badge to next stop */}
            {!isLast && stop.durationToNext && (
              <div className="my-2.5 flex items-center gap-2 text-xs text-vivugo-neutral-500 pl-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-vivugo-sky-50 text-vivugo-sky-700 border border-vivugo-sky-100 font-medium">
                  {renderModeIcon(stop.modeToNext)}
                  <span>{stop.durationToNext}</span>
                  {stop.distanceToNext && (
                    <span>· {stop.distanceToNext}</span>
                  )}
                </span>
                <span className="text-[11px] text-vivugo-neutral-400">
                  Tuyến đường kế tiếp
                </span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default RouteRibbon;
