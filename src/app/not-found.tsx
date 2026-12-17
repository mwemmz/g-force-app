import Link from 'next/link';
import Image from 'next/image';
import { IMG } from '@/lib/imagery';

export default function NotFound() {
  return (
    <main className="relative isolate grid min-h-[100dvh] place-items-center bg-background px-6 text-center">
      <Image src={IMG.notFound.src} alt="" fill sizes="100vw" className="-z-20 object-cover" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-[#05080f]/80" />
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
