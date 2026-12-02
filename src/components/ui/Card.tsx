import type { HTMLAttributes, ReactNode } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  variant?: 'surface' | 'subtle';
  interactive?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const PADDING_MAP = {
  none: '',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-5 sm:p-6',
};

/**
 * Crisp editorial card with 1px border and clean 10px radius.
 */
export function Card({
  children,
  variant = 'surface',
  interactive = false,
  padding = 'md',
  className = '',
  ...props
}: CardProps) {
  return (
    <div
      className={[
        'rounded-[10px] border transition-all',
        variant === 'surface'
          ? 'bg-white border-[#D6D3CB] shadow-[0_1px_2px_rgba(17,17,17,0.04)]'
          : 'bg-[#EAE8E1] border-[#D6D3CB]',
        interactive
          ? 'hover:border-[#111111] hover:shadow-[0_4px_12px_rgba(17,17,17,0.06)] active:scale-[0.995]'
          : '',
        PADDING_MAP[padding],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {children}
    </div>
  );
}
