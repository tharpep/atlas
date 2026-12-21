import { Toast as ToastPrimitive } from "@base-ui/react/toast"
import { XIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { toneDot, type Tone } from "@/components/system/tone"

const manager = ToastPrimitive.createToastManager()

interface ToastOptions {
  title: string
  description?: string
  tone?: Tone
  action?: { label: string; onClick: () => void }
  duration?: number
}

export function toast({ title, description, tone = "neutral", action, duration }: ToastOptions) {
  const id: string = manager.add({
    title,
    description,
    type: tone,
    priority: tone === "err" ? "high" : "low",
    timeout: duration ?? (action ? 8000 : 4000),
    actionProps: action && {
      children: action.label,
      onClick: () => {
        action.onClick()
        manager.close(id)
      },
    },
  })
  return id
}

function ToastList() {
  const { toasts } = ToastPrimitive.useToastManager()
  return toasts.map((item) => (
    <ToastPrimitive.Root
      key={item.id}
      toast={item}
      data-slot="toast"
      className="pointer-events-auto flex w-full items-start gap-3 rounded-lg border border-line bg-popover p-3 text-popover-foreground shadow-floating transition-all duration-200 data-limited:hidden data-starting-style:translate-y-2 data-starting-style:opacity-0 data-ending-style:translate-y-2 data-ending-style:opacity-0"
    >
      <ToastPrimitive.Content className="flex min-w-0 flex-1 items-start gap-2.5">
        <span
          aria-hidden
          className={cn("mt-1.5 size-2 shrink-0 rounded-full", toneDot[(item.type ?? "neutral") as Tone])}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <ToastPrimitive.Title className="text-body font-medium text-ink" />
          <ToastPrimitive.Description className="text-meta text-muted-foreground" />
        </div>
        {item.actionProps && (
          <ToastPrimitive.Action className="-my-1 inline-flex shrink-0 items-center rounded-md px-2 text-body font-medium text-primary outline-none transition-colors hover:bg-raised focus-visible:ring-3 focus-visible:ring-ring/50 phone:min-h-[var(--tap-min)] desk:min-h-8" />
        )}
      </ToastPrimitive.Content>
      <ToastPrimitive.Close
        aria-label="Dismiss"
        className="-m-1 inline-flex shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-raised hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50 phone:size-[var(--tap-min)] desk:size-8"
      >
        <XIcon className="size-4" />
      </ToastPrimitive.Close>
    </ToastPrimitive.Root>
  ))
}

export function Toaster({ className }: { className?: string }) {
  return (
    <ToastPrimitive.Provider toastManager={manager} limit={3}>
      <ToastPrimitive.Portal>
        <ToastPrimitive.Viewport
          data-slot="toaster"
          className={cn(
            "pointer-events-none fixed inset-x-0 bottom-[var(--toast-offset,0px)] z-[var(--z-toast)] flex flex-col-reverse gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] desk:inset-x-auto desk:right-0 desk:w-96 desk:p-4",
            className
          )}
        >
          <ToastList />
        </ToastPrimitive.Viewport>
      </ToastPrimitive.Portal>
    </ToastPrimitive.Provider>
  )
}
