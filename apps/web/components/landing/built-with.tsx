import { BUILT_WITH } from "@/lib/fixtures/landing";
import { Reveal } from "./reveal";

export function BuiltWith() {
  return (
    <section className="mx-auto w-full max-w-[70rem] px-6 py-16 sm:px-12 lg:px-16" data-testid="built-with">
      <Reveal>
        <p className="text-center text-xs font-medium tracking-wide text-muted uppercase">Built with</p>
        <ul className="mt-6 flex flex-wrap items-center justify-center gap-x-10 gap-y-4">
          {BUILT_WITH.map((item) => (
            <li key={item.name}>
              <a
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-medium text-ink-2 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand [@media(hover:hover)]:hover:text-ink"
              >
                {item.name}
              </a>
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}
