import Link from "next/link";

export default function NotFound() {
  return (
    <div className="pt-16 max-w-lg">
      <h1 className="display text-[44px]">Nothing at this address</h1>
      <p className="text-ink-2 mt-3">The page or ticker you asked for doesn&apos;t exist here.</p>
      <Link href="/" className="inline-block mt-6 rounded-full bg-ink text-white px-5 py-2.5">Back to money paths</Link>
    </div>
  );
}
