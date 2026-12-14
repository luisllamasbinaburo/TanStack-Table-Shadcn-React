import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Input de shadcn con un icono opcional a la izquierda. */
function Input({ className, icon, ...props }: ComponentProps<'input'> & { icon?: ReactNode }) {
  const input = <input data-slot="input" className={cn('ui-input', !icon && className)} {...props} />
  if (!icon) return input
  return (
    <div className={cn('ui-input-group', className)}>
      {icon}
      {input}
    </div>
  )
}

export { Input }
