import type { ButtonHTMLAttributes } from 'react'

const VARIANTS = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  quiet: 'btn-quiet',
  danger: 'btn-danger',
} as const

export type ButtonVariant = keyof typeof VARIANTS

/** The app's button: 56px high, with a solid lower edge that compresses on press. Styles live in app.css. */
export function Button({ variant = 'primary', className = '', type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return <button type={type} className={`btn ${VARIANTS[variant]} ${className}`} {...rest} />
}
