import { BuiltWith } from "@/components/landing/built-with";
import { Capabilities } from "@/components/landing/capabilities";
import { Continuity } from "@/components/landing/continuity";
import { Hero } from "@/components/landing/hero";
import { Honesty } from "@/components/landing/honesty";
import { Modes } from "@/components/landing/modes";
import { SiteFooter } from "@/components/site-footer";

export default function Home() {
  return (
    <>
      <Hero />
      <Continuity />
      <Honesty />
      <Modes />
      <Capabilities />
      <BuiltWith />
      <SiteFooter />
    </>
  );
}
