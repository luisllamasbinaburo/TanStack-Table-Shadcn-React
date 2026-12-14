import type { ComponentProps } from 'react'
import { Popover as PopoverPrimitive } from '@base-ui/react/popover'
import { cn, type WithClassName } from '@/lib/utils'

type PositionerProps = Pick<
  ComponentProps<typeof PopoverPrimitive.Positioner>,
  'side' | 'sideOffset' | 'align' | 'alignOffset' | 'collisionPadding'
>

const Popover = PopoverPrimitive.Root
const PopoverTrigger = PopoverPrimitive.Trigger

function PopoverContent({
  className,
  side,
  sideOffset = 8,
  align = 'center',
  alignOffset,
  collisionPadding,
  ...props
}: WithClassName<ComponentProps<typeof PopoverPrimitive.Popup>> & PositionerProps) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner
        className="ui-positioner ui-popover-positioner"
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        collisionPadding={collisionPadding}
      >
        <PopoverPrimitive.Popup data-slot="popover-content" className={cn('ui-popover', className)} {...props} />
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  )
}

export { Popover, PopoverTrigger, PopoverContent }
