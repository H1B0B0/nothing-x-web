import { ChevronDown, HeartPulse, LayoutGrid, Watch, Wrench, type LucideIcon } from "lucide-react"

const sections = [
  ["Montre", Watch],
  ["Écran", LayoutGrid],
  ["Outils", Wrench],
  ["Santé", HeartPulse],
] as const
export type WatchSection = (typeof sections)[number][0]

export function WatchNav({
  section,
  select,
  screen,
}: {
  section: WatchSection
  select: (section: WatchSection) => void
  screen: boolean
}) {
  return (
    <div
      role="group"
      aria-label="Commandes de la montre"
      className="flex items-stretch gap-1 rounded-[24px] bg-page p-1.5"
    >
      {sections.map(([label, Icon]) =>
        label === "Écran" && !screen ? null : (
          <button
            key={label}
            aria-pressed={section === label}
            onClick={() => select(label)}
            className="flex min-w-0 flex-1 flex-col items-center justify-center gap-1.5 rounded-[19px] px-0.5 py-3 text-xs font-medium text-soft hover:text-ink aria-pressed:bg-ink aria-pressed:text-page"
          >
            <Icon size={20} strokeWidth={1.7} aria-hidden="true" />
            {label}
          </button>
        ),
      )}
    </div>
  )
}

export function RowTitle({ icon: Icon, children }: { icon: LucideIcon; children: string }) {
  return (
    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 font-medium [&::-webkit-details-marker]:hidden [[open]>&>svg]:rotate-180">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-tile">
        <Icon size={17} strokeWidth={1.7} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">{children}</span>
      <ChevronDown
        size={16}
        aria-hidden="true"
        className="mr-1 shrink-0 text-soft transition-transform"
      />
    </summary>
  )
}
