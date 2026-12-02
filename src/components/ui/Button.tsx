import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#111111] text-white border border-[#111111] hover:bg-[#262626] active:bg-[#000000]',
  secondary:
    'bg-white text-[#111111] border border-[#111111] hover:bg-[#EAE8E1] active:bg-[#E0DDD4]',
  ghost:
    'bg-transparent text-[#57534E] border border-transparent hover:bg-[#EAE8E1] hover:text-[#111111]',
  danger:
    'bg-[#E9411B] text-white border border-[#E9411B] hover:bg-[#D13612]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[38px] px-3 text-[13px] rounded-[8px] gap-1.5',
  md: 'min-h-[44px] px-4 text-[14px] rounded-[8px] gap-2',
  lg: 'min-h-[48px] px-5 text-[15px] rounded-[10px] gap-2',
};

/**
 * Shared accessible button primitive aligned with the editorial template system.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  leftIcon,
  rightIcon,
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={[
        'inline-flex items-center justify-center font-semibold transition-colors cursor-pointer select-none disabled:opacity-50 disabled:cursor-not-allowed',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth ? 'w-full' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {leftIcon}
      {children}
      {rightIcon}
    </button>
  );
}
