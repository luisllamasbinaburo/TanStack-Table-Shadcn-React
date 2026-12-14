import { clsx, type ClassValue } from 'clsx'

/** Composicion de clases (en shadcn es `clsx` + `tailwind-merge`; sin Tailwind basta `clsx`). */
export function cn(...inputs: ClassValue[]) {
  return clsx(inputs)
}

/**
 * Base UI acepta `className` como texto o como funcion del estado. Nuestros wrappers
 * solo admiten texto, que es lo que combinan con sus clases `ui-*`.
 */
export type WithClassName<P> = Omit<P, 'className'> & { className?: string }
