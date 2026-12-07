'use client';

export default function WorkspaceError({ reset }: { reset: () => void }) {
  return <section className="panel grid max-w-md gap-3 p-6">
    <h1 className="text-xl font-semibold">Unable to load the workspace</h1>
    <p className="eyebrow">Please try again in a moment.</p>
    <div><button className="primary" onClick={reset}>Try again</button></div>
  </section>;
}
