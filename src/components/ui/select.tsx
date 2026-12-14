import type { ComponentProps } from 'react'
import { Select as SelectPrimitive } from '@base-ui/react/select'
import { Check, ChevronDown } from 'lucide-react'
import { cn, type WithClassName } from '@/lib/utils'

const Select = SelectPrimitive.Root
const SelectGroup = SelectPrimitive.Group
const SelectValue = SelectPrimitive.Value

function SelectTrigger({ className, children, ...props }: WithClassName<ComponentProps<typeof SelectPrimitive.Trigger>>) {
  return (
    <SelectPrimitive.Trigger data-slot="select-trigger" className={cn('ui-select-trigger', className)} {...props}>
      <span className="ui-select-value">{children}</span>
      <SelectPrimitive.Icon className="ui-select-chevron" render={<ChevronDown />} />
    </SelectPrimitive.Trigger>
  )
}

function SelectContent({ className, children, ...props }: WithClassName<ComponentProps<typeof SelectPrimitive.Popup>>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner className="ui-positioner ui-select-positioner" alignItemWithTrigger={false} sideOffset={4}>
        <SelectPrimitive.Popup data-slot="select-content" className={cn('ui-select-content', className)} {...props}>
          <SelectPrimitive.List className="ui-select-viewport">{children}</SelectPrimitive.List>
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  )
}

function SelectItem({ className, children, ...props }: WithClassName<ComponentProps<typeof SelectPrimitive.Item>>) {
  return (
    <SelectPrimitive.Item data-slot="select-item" className={cn('ui-select-item', className)} {...props}>
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="ui-select-item-indicator">
        <Check />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  )
}

export { Select, SelectGroup, SelectValue, SelectTrigger, SelectContent, SelectItem }
