import React from 'react';
import type { VehicleType } from '../../types';
import { cn, formatPlate } from '../../utils/format';

interface PlateBadgeProps {
  plate: string;
  vehicleType?: VehicleType;
  size?: 'sm' | 'md';
  className?: string;
}

export const PlateBadge: React.FC<PlateBadgeProps> = ({
  plate,
  vehicleType = 'car',
  size = 'sm',
  className,
}) => {
  const isEv = vehicleType === 'ev';
  const isCommercial = vehicleType === 'lorry' || vehicleType === 'auto';

  return (
    <span
      className={cn(
        'ind-plate',
        isEv && 'ind-plate-ev',
        isCommercial && 'ind-plate-commercial',
        size === 'sm' ? 'text-[10px] tracking-wider' : 'text-xs tracking-widest',
        className
      )}
    >
      <span
        className={cn(
          'flex h-full flex-col items-center justify-center bg-[#1d4ed8] px-1 text-[7px] font-bold leading-none text-white',
          size === 'sm' ? 'py-1' : 'py-1.5 px-1.5'
        )}
      >
        <span>IN</span>
        <span className="mt-0.5 text-[6px]">D</span>
      </span>
      <span className={cn(size === 'sm' ? 'px-2 py-0.5' : 'px-2.5 py-1')}>
        {formatPlate(plate) || 'TN-00-XX-0000'}
      </span>
    </span>
  );
};
