export default function ConquistasLoading() {
  return (
    <div className="min-h-screen bg-[var(--background)] px-4 py-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        <div className="h-6 w-24 animate-pulse rounded-lg bg-[var(--subbackground)]" />
        <div className="h-52 animate-pulse rounded-[28px] bg-[var(--bgcard)]" />
        <div className="h-12 animate-pulse rounded-2xl bg-[var(--bgcard)]" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="h-44 animate-pulse rounded-[20px] bg-[var(--bgcard)]"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
