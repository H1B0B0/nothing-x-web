import { useEffect, useRef, type ReactNode, type ComponentProps } from "react"
import { X, Check, ChevronDown } from "lucide-react"

export function Modal({
  title,
  children,
  wide,
  close,
}: {
  title: string
  children: ReactNode
  wide?: boolean
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const start = useRef(0)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    dialog.querySelector("h2")?.focus({ preventScroll: true })
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
      className={
        "m-auto max-h-[92dvh] w-full max-w-none overscroll-contain rounded-t-[32px] bg-panel text-ink backdrop:bg-black/65 backdrop:backdrop-blur-sm max-sm:mb-0 max-sm:scroll-pt-20 sm:max-h-[90dvh] sm:w-[94vw] sm:rounded-[32px] " +
        (wide ? "max-sm:h-[92dvh] sm:max-w-[620px]" : "sm:max-w-[480px]")
      }
    >
      <section
        className={
          "min-h-full space-y-4 px-[18px] pb-[calc(24px+env(safe-area-inset-bottom))] " +
          (wide ? "sm:p-7" : "sm:space-y-5 sm:p-8")
        }
      >
        <div className="row max-sm:sticky max-sm:top-0 max-sm:z-20 max-sm:h-[76px] max-sm:bg-panel max-sm:pt-3">
          <div
            className="absolute inset-x-0 top-0 flex h-6 touch-none justify-center pt-2 sm:hidden"
            aria-hidden="true"
            onPointerDown={(e) => {
              start.current = e.clientY
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId) && e.clientY - start.current > 60)
                close()
            }}
          >
            <span className="h-1 w-9 rounded-full bg-soft/45" />
          </div>
          <h2
            tabIndex={-1}
            className="text-[22px] font-medium leading-tight tracking-tight outline-none! sm:text-2xl"
          >
            {title}
          </h2>
          <button className="round shrink-0 bg-tile" aria-label="Fermer" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  )
}

export function Switch({
  value,
  label,
  toggle,
}: {
  value?: boolean
  label: string
  toggle: (value: boolean) => void
}) {
  return (
    <button
      role="switch"
      aria-checked={!!value}
      disabled={value === undefined}
      onClick={() => toggle(!value)}
      className="row min-h-11 w-full py-1 text-left"
    >
      <span>{label}</span>
      {value === undefined ? <span className="text-xs">Indisponible</span> : <Toggle on={value} />}
    </button>
  )
}
export function Toggle({ on }: { on: boolean }) {
  return (
    <span
      className={
        "flex h-6 w-11 shrink-0 rounded-full p-1 transition-colors " + (on ? "bg-accent" : "bg-soft/50")
      }
    >
      <span
        className={"size-4 rounded-full bg-white transition-transform " + (on ? "translate-x-5" : "")}
      />
    </span>
  )
}

export function Select({ compact = false, ...props }: ComponentProps<"select"> & { compact?: boolean }) {
  return (
    <span className={"relative block min-w-0 " + (compact ? "w-full sm:w-[57%]" : "w-full")}>
      <select
        {...props}
        className={
          "block w-full appearance-none truncate bg-tile pr-12 pl-4 text-ink hover:brightness-110 " +
          (compact ? "h-12 rounded-xl" : "h-14 rounded-2xl")
        }
      />
      <ChevronDown
        size={18}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2"
      />
    </span>
  )
}

export function Options({
  options,
  current,
  select,
}: {
  options: string[]
  current: string
  select: (value: string) => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option}
          aria-pressed={option === current}
          onClick={() => select(option)}
          className="pill flex items-center gap-1 aria-pressed:bg-ink aria-pressed:text-page"
        >
          {option === current && <Check size={14} />}
          {option}
        </button>
      ))}
    </div>
  )
}
