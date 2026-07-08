import Image from "next/image";

const LOGO_URL = "https://ik.imagekit.io/jnfi67ghv/WhatsApp%20Image%202025-05-21%20at%2015.16.44.jpeg?updatedAt=1747822415793";

export function SiteHeader({ siteName }: { siteName: string }) {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2">
          <Image src={LOGO_URL} alt={siteName} width={40} height={40} className="h-9 w-9 rounded-md object-cover" />
          <span className="font-display text-base font-semibold text-foreground">{siteName}</span>
        </div>
        <a
          href="#register"
          className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Register
        </a>
      </div>
    </header>
  );
}
