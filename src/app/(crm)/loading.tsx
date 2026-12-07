export default function Loading() {
  return <div aria-live="polite" className="grid animate-pulse gap-4 motion-reduce:animate-none">
    <span className="sr-only">Loading workspace</span>
    <div className="h-8 w-40 rounded bg-slate-200 dark:bg-slate-800" />
    <div className="grid gap-4 sm:grid-cols-3">
      {[1, 2, 3].map(key => <div key={key} className="h-28 rounded-2xl bg-slate-200 dark:bg-slate-800" />)}
    </div>
  </div>;
}
