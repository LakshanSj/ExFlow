import type { ButtonHTMLAttributes, ReactNode } from 'react';

export interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  tone?: 'primary' | 'teal' | 'neutral';
  icon?: ReactNode;
  count?: number;
}

/**
 * Editorial filter chip with >=40px touch height and crisp active state.
 */
export function Chip({
  active = false,
  tone = 'primary',
  icon,
  count,
  children,
  className = '',
  type = 'button',
  ...props
}: ChipProps) {
  const activeStyle =
    tone === 'teal'
      ? 'bg-[#0F9D92] text-white border-[#0F9D92]'
      : 'bg-[#111111] text-white border-[#111111]';

  const inactiveStyle =
    'bg-white text-[#57534E] border-[#D6D3CB] hover:border-[#111111] hover:text-[#111111]';

  return (
    <button
      type={type}
      aria-pressed={active}
      className={[
        'inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[38px] px-3.5 py-1.5 rounded-[8px] border text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer select-none shrink-0',
        active ? activeStyle : inactiveStyle,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {icon}
      <span>{children}</span>
      {typeof count === 'number' && (
        <span
          className={[
            'ml-0.5 px-1.5 py-0.5 rounded-[4px] text-[11px] font-semibold leading-none tabular-nums',
            active ? 'bg-white/20 text-white' : 'bg-[#EAE8E1] text-[#57534E]',
          ].join(' ')}
        >
          {count}
        </span>
      )}
    </button>
  );
}
