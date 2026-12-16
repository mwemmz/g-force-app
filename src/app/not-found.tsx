import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="min-h-[100dvh] grid place-items-center bg-background px-6 text-center">
      <div>
        <p className="text-sm font-semibold text-primary">404</p>
        <h1 className="mt-2 text-3xl font-bold text-foreground">Page not found</h1>
        <p className="mt-3 text-muted-foreground">The page you requested does not exist.</p>
        <Link href="/" className="mt-6 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
          Return to dashboard
        </Link>
      </div>
    </main>
  );
}
