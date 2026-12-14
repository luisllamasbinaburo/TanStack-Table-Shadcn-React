import type { ComponentProps } from 'react'
import { Menu as MenuPrimitive } from '@base-ui/react/menu'
import { Check, ChevronRight } from 'lucide-react'
import { cn, type WithClassName } from '@/lib/utils'

/**
 * Piezas comunes de DropdownMenu y ContextMenu: en Base UI ambos comparten las mismas
 * piezas de menu y solo cambian la raiz y el disparador.
 */

type PositionerProps = Pick<
  ComponentProps<typeof MenuPrimitive.Positioner>,
  'side' | 'sideOffset' | 'align' | 'alignOffset' | 'collisionPadding'
>

const MenuGroup = MenuPrimitive.Group
const MenuSub = MenuPrimitive.SubmenuRoot
const MenuRadioGroup = MenuPrimitive.RadioGroup

function MenuContent({
  className,
  side,
  sideOffset,
  align,
  alignOffset,
  collisionPadding = 8,
  ...props
}: WithClassName<ComponentProps<typeof MenuPrimitive.Popup>> & PositionerProps) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner
        className="ui-positioner ui-menu-positioner"
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        collisionPadding={collisionPadding}
      >
        <MenuPrimitive.Popup data-slot="menu-content" className={cn('ui-menu', className)} {...props} />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  )
}

function MenuItem({ className, ...props }: WithClassName<ComponentProps<typeof MenuPrimitive.Item>>) {
  return <MenuPrimitive.Item data-slot="menu-item" className={cn('ui-menu-item', className)} {...props} />
}

function MenuCheckboxItem({ className, children, ...props }: WithClassName<ComponentProps<typeof MenuPrimitive.CheckboxItem>>) {
  return (
    <MenuPrimitive.CheckboxItem
      data-slot="menu-checkbox-item"
      className={cn('ui-menu-item ui-menu-checkbox-item', className)}
      {...props}
    >
      <span className="ui-checkbox" aria-hidden="true">
        <MenuPrimitive.CheckboxItemIndicator className="ui-checkbox-indicator">
          <Check strokeWidth={3.5} />
        </MenuPrimitive.CheckboxItemIndicator>
      </span>
      {children}
    </MenuPrimitive.CheckboxItem>
  )
}

function MenuRadioItem({ className, ...props }: WithClassName<ComponentProps<typeof MenuPrimitive.RadioItem>>) {
  return <MenuPrimitive.RadioItem data-slot="menu-radio-item" className={cn('ui-menu-item', className)} {...props} />
}

function MenuLabel({ className, ...props }: WithClassName<ComponentProps<typeof MenuPrimitive.GroupLabel>>) {
  return <MenuPrimitive.GroupLabel data-slot="menu-label" className={cn('ui-menu-label', className)} {...props} />
}

function MenuSeparator({ className, ...props }: WithClassName<ComponentProps<typeof MenuPrimitive.Separator>>) {
  return <MenuPrimitive.Separator data-slot="menu-separator" className={cn('ui-menu-separator', className)} {...props} />
}

function MenuSubTrigger({ className, children, ...props }: WithClassName<ComponentProps<typeof MenuPrimitive.SubmenuTrigger>>) {
  return (
    <MenuPrimitive.SubmenuTrigger
      data-slot="menu-sub-trigger"
      className={cn('ui-menu-item ui-menu-sub-trigger', className)}
      {...props}
    >
      {children}
      <ChevronRight className="ui-menu-chevron" />
    </MenuPrimitive.SubmenuTrigger>
  )
}

export {
  MenuContent,
  MenuGroup,
  MenuItem,
  MenuCheckboxItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuLabel,
  MenuSeparator,
  MenuSub,
  MenuSubTrigger,
}
