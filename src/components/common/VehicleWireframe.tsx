import React from 'react';
import type { VehicleType } from '../../types';

interface VehicleWireframeProps {
  type: VehicleType;
  className?: string;
}

export const VehicleWireframe: React.FC<VehicleWireframeProps> = ({ type, className }) => {
  if (type === 'bike') {
    return (
      <svg viewBox="0 0 240 100" fill="none" className={className}>
        <circle cx="54" cy="70" r="21" stroke="currentColor" strokeWidth="2" opacity="0.85" />
        <circle cx="54" cy="70" r="10" stroke="currentColor" strokeWidth="1.2" opacity="0.45" />
        <circle cx="186" cy="70" r="21" stroke="currentColor" strokeWidth="2" opacity="0.85" />
        <circle cx="186" cy="70" r="10" stroke="currentColor" strokeWidth="1.2" opacity="0.45" />
        <path
          d="M54 70 L84 42 L134 38 L156 26 L166 26 L158 44 L186 70 M84 42 L114 68 L158 44 M94 34 L132 34 M156 26 L144 20 M66 64 L40 58"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M98 39 C112 24 138 24 148 39" stroke="currentColor" strokeWidth="1.8" opacity="0.8" />
        <line x1="158" y1="68" x2="112" y2="68" stroke="currentColor" strokeWidth="3" opacity="0.45" />
      </svg>
    );
  }

  if (type === 'lorry') {
    return (
      <svg viewBox="0 0 240 100" fill="none" className={className}>
        <rect x="16" y="18" width="136" height="52" rx="4" stroke="currentColor" strokeWidth="2" />
        <line x1="16" y1="44" x2="152" y2="44" stroke="currentColor" strokeWidth="1" opacity="0.3" />
        <path
          d="M152 34 H196 L216 54 V70 H152 V34 Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M162 40 H192 L205 53 H162 Z" stroke="currentColor" strokeWidth="1.5" opacity="0.65" />
        <circle cx="50" cy="76" r="13" stroke="currentColor" strokeWidth="2" className="fill-slate-50 dark:fill-[#0d1118]" />
        <circle cx="82" cy="76" r="13" stroke="currentColor" strokeWidth="2" className="fill-slate-50 dark:fill-[#0d1118]" />
        <circle cx="186" cy="76" r="13" stroke="currentColor" strokeWidth="2" className="fill-slate-50 dark:fill-[#0d1118]" />
        <circle cx="50" cy="76" r="5" stroke="currentColor" strokeWidth="1.3" opacity="0.6" />
        <circle cx="82" cy="76" r="5" stroke="currentColor" strokeWidth="1.3" opacity="0.6" />
        <circle cx="186" cy="76" r="5" stroke="currentColor" strokeWidth="1.3" opacity="0.6" />
      </svg>
    );
  }

  if (type === 'auto') {
    return (
      <svg viewBox="0 0 240 100" fill="none" className={className}>
        <path
          d="M52 72 V34 C52 24 62 18 74 18 H152 C164 18 176 32 182 52 L198 62 V72 H52 Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M62 28 H148 L164 52 H62 Z" stroke="currentColor" strokeWidth="1.4" opacity="0.5" />
        <line x1="112" y1="28" x2="112" y2="72" stroke="currentColor" strokeWidth="1.5" opacity="0.6" />
        <circle cx="76" cy="76" r="12" stroke="currentColor" strokeWidth="2" className="fill-slate-50 dark:fill-[#0d1118]" />
        <circle cx="176" cy="76" r="12" stroke="currentColor" strokeWidth="2" className="fill-slate-50 dark:fill-[#0d1118]" />
        <circle cx="76" cy="76" r="4" stroke="currentColor" strokeWidth="1.3" opacity="0.6" />
        <circle cx="176" cy="76" r="4" stroke="currentColor" strokeWidth="1.3" opacity="0.6" />
      </svg>
    );
  }

  // Car / EV wireframe
  return (
    <svg viewBox="0 0 240 96" fill="none" className={className}>
      <path
        d="M22 64 L30 46 C34 39 42 36 52 35 L78 20 C88 15 104 14 134 15 L168 30 L204 38 C214 40 220 47 220 56 V64 H22 Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M66 36 L86 23 C95 20 112 19 132 20 L158 32 L158 36 Z"
        stroke="currentColor"
        strokeWidth="1.4"
        opacity="0.55"
      />
      <line x1="114" y1="20" x2="114" y2="62" stroke="currentColor" strokeWidth="1.2" opacity="0.35" />
      <circle cx="64" cy="66" r="15" stroke="currentColor" strokeWidth="2" className="fill-slate-50 dark:fill-[#0d1118]" />
      <circle cx="176" cy="66" r="15" stroke="currentColor" strokeWidth="2" className="fill-slate-50 dark:fill-[#0d1118]" />
      <circle cx="64" cy="66" r="6" stroke="currentColor" strokeWidth="1.4" opacity="0.6" />
      <circle cx="176" cy="66" r="6" stroke="currentColor" strokeWidth="1.4" opacity="0.6" />
      {type === 'ev' && (
        <path
          d="M122 44 L116 53 H124 L118 62"
          stroke="#22c55e"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
};
