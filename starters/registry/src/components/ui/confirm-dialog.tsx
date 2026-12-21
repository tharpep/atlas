import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog"

import { Button } from "@/components/ui/button"

interface ConfirmOptions {
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
}

type Confirm = (options: ConfirmOptions) => Promise<boolean>

const ConfirmContext = createContext<Confirm | null>(null)

export function useConfirm(): Confirm {
  const confirm = useContext(ConfirmContext)
  if (!confirm) throw new Error("useConfirm needs a ConfirmProvider above it")
  return confirm
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null)
  const [open, setOpen] = useState(false)
  const resolver = useRef<((answer: boolean) => void) | null>(null)

  const settle = useCallback((answer: boolean) => {
    resolver.current?.(answer)
    resolver.current = null
    setOpen(false)
  }, [])

  const confirm = useCallback<Confirm>((next) => {
    resolver.current?.(false)
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve
      setOptions(next)
      setOpen(true)
    })
  }, [])

  useEffect(
    () => () => {
      resolver.current?.(false)
      resolver.current = null
    },
    []
  )

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <AlertDialogPrimitive.Root
        open={open}
        onOpenChange={(next) => {
          if (!next) settle(false)
        }}
      >
        <AlertDialogPrimitive.Portal>
          <AlertDialogPrimitive.Backdrop
            data-slot="confirm-overlay"
            className="fixed inset-0 isolate z-[calc(var(--z-palette)+1)] bg-black/10 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0"
          />
          <AlertDialogPrimitive.Popup
            data-slot="confirm-dialog"
            className="fixed top-1/2 left-1/2 z-[calc(var(--z-palette)+1)] grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl bg-popover p-4 text-body text-popover-foreground ring-1 ring-foreground/10 duration-100 outline-none desk:max-w-sm data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
          >
            <div className="flex flex-col gap-2">
              <AlertDialogPrimitive.Title className="text-title font-medium text-ink">
                {options?.title}
              </AlertDialogPrimitive.Title>
              {options?.description && (
                <AlertDialogPrimitive.Description className="text-body text-muted-foreground">
                  {options.description}
                </AlertDialogPrimitive.Description>
              )}
            </div>
            <div className="-mx-4 -mb-4 flex flex-col-reverse gap-2 rounded-b-xl border-t bg-raised/50 p-4 desk:flex-row desk:justify-end">
              <Button
                variant="outline"
                className="phone:min-h-[var(--tap-min)]"
                onClick={() => settle(false)}
              >
                {options?.cancelLabel ?? "Cancel"}
              </Button>
              <Button
                variant={options?.destructive ? "destructive" : "default"}
                className="phone:min-h-[var(--tap-min)]"
                onClick={() => settle(true)}
              >
                {options?.confirmLabel ?? "Confirm"}
              </Button>
            </div>
          </AlertDialogPrimitive.Popup>
        </AlertDialogPrimitive.Portal>
      </AlertDialogPrimitive.Root>
    </ConfirmContext.Provider>
  )
}
