/** Mobile-only sticky CTA, pure CSS/anchor — no client JS needed for a same-page scroll link. */
export function StickyRegisterBar({ label }: { label: string }) {
  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 p-3 backdrop-blur md:hidden"
      style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
    >
      <a
        href="#register"
        className="flex w-full items-center justify-center rounded-xl bg-primary py-3.5 text-base font-semibold text-primary-foreground"
      >
        {label}
      </a>
    </div>
  );
}
