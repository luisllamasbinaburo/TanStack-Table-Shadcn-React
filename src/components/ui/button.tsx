import type { ComponentProps } from 'react'
import { Button as ButtonPrimitive } from '@base-ui/react/button'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn, type WithClassName } from '@/lib/utils'

const buttonVariants = cva('ui-button', {
  variants: {
    variant: {
      default: 'ui-button--default',
      secondary: 'ui-button--secondary',
      ghost: 'ui-button--ghost',
      outline: 'ui-button--outline',
    },
    size: {
      default: 'ui-button--size-default',
      sm: 'ui-button--size-sm',
      xs: 'ui-button--size-xs',
      icon: 'ui-button--size-icon',
      'icon-sm': 'ui-button--size-icon-sm',
      'icon-xs': 'ui-button--size-icon-xs',
    },
  },
  defaultVariants: { variant: 'default', size: 'default' },
})

type ButtonProps = WithClassName<ComponentProps<typeof ButtonPrimitive>> & VariantProps<typeof buttonVariants> & { loading?: boolean }

function Button({ className, variant, size, loading = false, children, disabled, ...props }: ButtonProps) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <span className="ui-button-spinner" aria-hidden="true" />}
      {children}
    </ButtonPrimitive>
  )
}

export { Button, buttonVariants }
