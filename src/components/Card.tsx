import type { ReactNode } from 'react'

/** Plain holds content, tappable is a button, reward is the only card that uses gold. */
export function Card({ variant = 'plain', onClick, className = '', children }: {
  variant?: 'plain' | 'tappable' | 'reward'; onClick?: () => void; className?: string; children: ReactNode
}) {
  const cls = `card card-${variant} ${className}`
  return variant === 'tappable' || onClick
    ? <button type="button" onClick={onClick} className={`${cls} w-full text-left`}>{children}</button>
    : <div className={cls}>{children}</div>
}
