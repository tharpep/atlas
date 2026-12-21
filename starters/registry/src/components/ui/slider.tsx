import { Slider as SliderPrimitive } from "@base-ui/react/slider"

import { cn } from "@/lib/utils"

function Slider<Value extends number | readonly number[]>({
  className,
  getAriaLabel,
  ...props
}: SliderPrimitive.Root.Props<Value> & {
  getAriaLabel?: (index: number) => string
}) {
  const current = props.value ?? props.defaultValue
  const count = typeof current === "number" || current === undefined ? 1 : current.length
  return (
    <SliderPrimitive.Root
      data-slot="slider"
      thumbAlignment="edge"
      className={cn("w-full data-disabled:opacity-50", className)}
      {...props}
    >
      <SliderPrimitive.Control
        data-slot="slider-control"
        className="flex h-8 w-full touch-none items-center select-none phone:h-[var(--tap-min)]"
      >
        <SliderPrimitive.Track
          data-slot="slider-track"
          className="relative h-1.5 w-full rounded-full bg-raised ring-1 ring-line ring-inset"
        >
          <SliderPrimitive.Indicator data-slot="slider-range" className="rounded-full bg-primary" />
          {Array.from({ length: count }, (_, index) => (
            <SliderPrimitive.Thumb
              key={index}
              index={index}
              getAriaLabel={getAriaLabel}
              data-slot="slider-thumb"
              className="size-4 rounded-full border border-primary bg-background shadow-sm outline-none transition-shadow after:absolute after:top-1/2 after:left-1/2 after:size-[var(--tap-min)] after:-translate-x-1/2 after:-translate-y-1/2 after:content-[''] hover:ring-4 hover:ring-ring/30 focus-visible:ring-4 focus-visible:ring-ring/50 data-dragging:ring-4 data-dragging:ring-ring/50"
            />
          ))}
        </SliderPrimitive.Track>
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  )
}

export { Slider }
