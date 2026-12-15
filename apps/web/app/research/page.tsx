import Link from "next/link";

export default function ResearchPage() {
  return (
    <Placeholder title="Research" checkpoint="CP-06" href="/" />
  );
}

function Placeholder({ title, checkpoint, href }: { title: string; checkpoint: string; href: string }) {
  return (
    <div className="mx-auto flex w-full max-w-[40rem] flex-1 flex-col justify-center px-6 py-24">
      <p className="text-xs font-medium tracking-wide text-muted uppercase">Placeholder</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em]">{title}</h1>
      <p className="mt-3 text-base leading-relaxed text-ink-2">This route opens at {checkpoint}.</p>
      <Link href={href} className="mt-8 inline-flex w-fit text-sm font-medium text-brand hover:underline">
        Back to Fathom
      </Link>
    </div>
  );
}
