/**
 * VivuGo Web — Global Loading State
 *
 * Shown during route transitions (React Suspense boundary).
 * Uses skeleton pattern that matches real content proportions.
 */
export default function Loading() {
  return (
    <div className="min-h-screen bg-vivugo-neutral-50">
      {/* Header skeleton */}
      <header className="border-b border-vivugo-neutral-200 bg-white">
        <div className="section-container flex h-16 items-center justify-between">
          <div className="h-7 w-24 rounded bg-vivugo-neutral-200 animate-pulse" />
          <nav className="hidden sm:flex items-center gap-6">
            {[40, 50, 45, 60].map((w, i) => (
              <div
                key={i}
                className="h-4 rounded bg-vivugo-neutral-200 animate-pulse"
                style={{ width: w }}
              />
            ))}
          </nav>
        </div>
      </header>

      {/* Hero skeleton */}
      <main>
        <section className="relative overflow-hidden bg-gradient-to-br from-vivugo-purple-600 to-vivugo-sky-500 py-20 sm:py-28">
          <div className="section-container">
            <div className="max-w-2xl space-y-4">
              <div className="h-4 w-32 rounded bg-white/20 animate-pulse" />
              <div className="h-10 w-3/4 rounded bg-white/20 animate-pulse" />
              <div className="h-6 w-1/2 rounded bg-white/20 animate-pulse" />
              <div className="flex gap-3 pt-4">
                <div className="h-12 w-40 rounded-lg bg-white/20 animate-pulse" />
                <div className="h-12 w-32 rounded-lg bg-white/10 animate-pulse" />
              </div>
            </div>
          </div>
        </section>

        {/* Content cards skeleton */}
        <section className="section-container py-12">
          <div className="h-7 w-40 rounded bg-vivugo-neutral-200 animate-pulse mb-6" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="card p-0">
                <div className="aspect-[4/3] bg-vivugo-neutral-200 animate-pulse" />
                <div className="p-4 space-y-2">
                  <div className="h-5 w-3/4 rounded bg-vivugo-neutral-200 animate-pulse" />
                  <div className="h-4 w-1/2 rounded bg-vivugo-neutral-100 animate-pulse" />
                  <div className="h-4 w-full rounded bg-vivugo-neutral-100 animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Screen reader announcement */}
      <span className="sr-only" role="status" aria-live="polite">
        Đang tải nội dung…
      </span>
    </div>
  );
}
