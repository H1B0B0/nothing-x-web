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
        "m-auto max-h-[90dvh] w-[94vw] rounded-[32px] bg-panel text-ink backdrop:bg-black/65 backdrop:backdrop-blur-sm " +
        (wide ? "max-w-[620px]" : "max-w-[480px]")
      }
    >
      <section className={wide ? "space-y-4 p-5 sm:p-7" : "space-y-5 p-6 sm:p-8"}>
        <div className="row">
          <h2 tabIndex={-1} className="text-2xl font-medium tracking-tight outline-none!">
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
      className="row w-full py-1 text-left"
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
