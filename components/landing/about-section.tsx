export function AboutSection({ description }: { description: string }) {
  return (
    <section id="about" aria-labelledby="about-heading" className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <h2 id="about-heading" className="font-display text-2xl font-bold text-foreground sm:text-3xl">
        About this event
      </h2>
      <div className="mt-6 whitespace-pre-line text-base leading-relaxed text-muted-foreground">{description}</div>
    </section>
  );
}
