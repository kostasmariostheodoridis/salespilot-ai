import Link from 'next/link';

export default function NotFound() {
  return <main className="grid min-h-[50vh] place-items-center p-8">
    <div className="panel grid gap-3 p-8">
      <h1 className="text-2xl font-semibold">Page unavailable</h1>
      <p className="eyebrow">The requested page could not be found.</p>
      <div><Link className="primary" href="/">Return to Overview</Link></div>
    </div>
  </main>;
}
