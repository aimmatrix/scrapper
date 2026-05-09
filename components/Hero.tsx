export default function Hero() {
  return (
    <header className="mx-auto w-full max-w-3xl px-4 pt-10 pb-2 text-center sm:pt-14">
      <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-rule bg-surface px-3 py-1 text-[11px] font-medium uppercase tracking-[0.18em] text-ink-soft">
        <span className="h-1.5 w-1.5 rounded-full bg-brand-500" aria-hidden="true" />
        Scrapper
      </div>

      <h1 className="font-display text-4xl font-semibold leading-[1.05] tracking-tight text-ink sm:text-5xl md:text-[3.5rem]">
        Outbound that earns the&nbsp;open.
      </h1>

      <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-ink-soft sm:text-lg">
        Describe your ICP. We surface real-world signals and write the
        opener&nbsp;— every claim cited.
      </p>

      <div className="mt-7 flex flex-col items-center justify-center gap-2.5 md:flex-row md:gap-3">
        <Chip label="Cited sources" />
        <Chip label="Under 80-word openers" />
        <Chip label="Streams live" />
      </div>
    </header>
  );
}

function Chip({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-surface px-3 py-1 text-xs font-medium text-ink-soft">
      <span
        className="h-1.5 w-1.5 rounded-full bg-brand-500"
        aria-hidden="true"
      />
      {label}
    </span>
  );
}
