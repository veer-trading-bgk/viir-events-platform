import Link from "next/link";

export default function NotFound() {
  return (
    <div className="theme-signal flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center text-foreground">
      <h1 className="font-display text-3xl font-bold">Page not found</h1>
      <p className="text-muted-foreground">This event may have ended, moved, or the link is incorrect.</p>
      <Link href="/" className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">
        Back to home
      </Link>
    </div>
  );
}
