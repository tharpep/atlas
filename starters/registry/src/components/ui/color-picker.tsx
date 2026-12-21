import { useState, type CSSProperties } from "react"

import { cn } from "@/lib/utils"
import { hexToHsl, hslToHex, normalizeHex, type Hsl } from "@/lib/color"
import { Input } from "@/components/ui/input"
import { Slider } from "@/components/ui/slider"

interface ColorPickerProps {
  value: string
  onChange: (hex: string) => void
  swatches?: string[]
  className?: string
}

interface Channel {
  key: keyof Hsl
  label: string
  max: number
  track: (hsl: Hsl) => string
}

const CHANNELS: Channel[] = [
  {
    key: "h",
    label: "Hue",
    max: 360,
    track: () =>
      "linear-gradient(to right, hsl(0 100% 50%), hsl(60 100% 50%), hsl(120 100% 50%), hsl(180 100% 50%), hsl(240 100% 50%), hsl(300 100% 50%), hsl(360 100% 50%))",
  },
  {
    key: "s",
    label: "Saturation",
    max: 100,
    track: ({ h, l }) => `linear-gradient(to right, hsl(${h} 0% ${l}%), hsl(${h} 100% ${l}%))`,
  },
  {
    key: "l",
    label: "Lightness",
    max: 100,
    track: ({ h, s }) => `linear-gradient(to right, hsl(${h} ${s}% 0%), hsl(${h} ${s}% 50%), hsl(${h} ${s}% 100%))`,
  },
]

function ColorPicker({ value, onChange, swatches, className }: ColorPickerProps) {
  const hex = normalizeHex(value) ?? "#000000"
  const [hsl, setHsl] = useState(() => hexToHsl(hex))
  const [seen, setSeen] = useState(hex)
  const [draft, setDraft] = useState(hex)
  const [editing, setEditing] = useState(false)

  if (hex !== seen) {
    setSeen(hex)
    if (hex !== hslToHex(hsl)) setHsl(hexToHsl(hex))
    if (!editing) setDraft(hex)
  }

  function setChannel(key: keyof Hsl, next: number) {
    const updated = { ...hsl, [key]: next }
    setHsl(updated)
    onChange(hslToHex(updated))
  }

  function typeHex(text: string) {
    setDraft(text)
    const trimmed = text.trim()
    const valid = normalizeHex(trimmed)
    if (valid && trimmed.replace(/^#/, "").length === 6) onChange(valid)
  }

  function commitHex() {
    const valid = normalizeHex(draft)
    if (valid && valid !== hex) onChange(valid)
    setDraft(valid ?? hex)
  }

  const invalid = draft.trim() !== "" && normalizeHex(draft) === null

  return (
    <div data-slot="color-picker" className={cn("flex w-full max-w-sm flex-col gap-4", className)}>
      <div className="flex items-center gap-3">
        <div
          role="img"
          aria-label={`Selected colour ${hex}`}
          style={{ backgroundColor: hex }}
          className="h-10 w-16 shrink-0 rounded-md border border-line"
        />
        <Input
          value={draft}
          onChange={(event) => typeHex(event.target.value)}
          onFocus={() => setEditing(true)}
          onBlur={() => {
            setEditing(false)
            commitHex()
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") commitHex()
          }}
          spellCheck={false}
          autoCapitalize="off"
          aria-label="Hex colour"
          aria-invalid={invalid || undefined}
          className="font-mono phone:h-[var(--tap-min)]"
        />
      </div>
      {CHANNELS.map((channel) => (
        <div key={channel.key} className="flex flex-col gap-0.5">
          <div className="flex items-baseline justify-between text-meta">
            <span className="text-ink-2">{channel.label}</span>
            <span className="font-mono text-caption text-muted-foreground">{hsl[channel.key]}</span>
          </div>
          <Slider
            min={0}
            max={channel.max}
            value={hsl[channel.key]}
            onValueChange={(next) => setChannel(channel.key, next)}
            getAriaLabel={() => channel.label}
            style={{ "--track": channel.track(hsl) } as CSSProperties}
            className="[&_[data-slot=slider-range]]:opacity-0 [&_[data-slot=slider-track]]:bg-[image:var(--track)]"
          />
        </div>
      ))}
      {swatches && swatches.length > 0 && (
        <div role="group" aria-label="Swatches" className="flex flex-wrap gap-2">
          {swatches.map((swatch) => {
            const normal = normalizeHex(swatch)
            return (
              <button
                key={swatch}
                type="button"
                aria-label={swatch}
                aria-pressed={normal === hex}
                onClick={() => normal && onChange(normal)}
                style={{ backgroundColor: swatch }}
                className="size-7 rounded-full border border-line outline-none transition-shadow focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:ring-2 aria-pressed:ring-primary aria-pressed:ring-offset-2 aria-pressed:ring-offset-background phone:size-[var(--tap-min)]"
              />
            )
          })}
        </div>
      )}
    </div>
  )
}

export { ColorPicker }
export type { ColorPickerProps }
