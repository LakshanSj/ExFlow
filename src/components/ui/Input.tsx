import type { InputHTMLAttributes, ReactNode } from 'react';
import { X } from 'lucide-react';

export interface SearchInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  leadingIcon?: ReactNode;
  onClear?: () => void;
  trailingAction?: ReactNode;
}

/**
 * Accessible search/text input with 48px touch-friendly height and crisp 1px border.
 */
export function SearchInput({
  leadingIcon,
  onClear,
  trailingAction,
  value,
  className = '',
  ...props
}: SearchInputProps) {
  const hasValue = typeof value === 'string' ? value.length > 0 : Boolean(value);

  return (
    <div
      className={[
        'flex items-center gap-2.5 w-full min-h-[48px] px-3.5 rounded-[8px] bg-white border border-[#111111]/25 focus-within:border-[#111111] focus-within:ring-2 focus-within:ring-[#111111]/10 transition-all',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {leadingIcon && <span className="text-[#57534E] shrink-0 flex items-center">{leadingIcon}</span>}
      <input
        value={value}
        className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[15px] text-[#111111] placeholder:text-[#78716C]"
        {...props}
      />
      {hasValue && onClear && (
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear search"
          className="w-8 h-8 rounded-[6px] flex items-center justify-center text-[#57534E] hover:bg-[#EAE8E1] hover:text-[#111111] transition-colors cursor-pointer shrink-0"
        >
          <X size={16} />
        </button>
      )}
      {trailingAction}
    </div>
  );
}
