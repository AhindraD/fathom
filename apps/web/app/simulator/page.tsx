import { Paper } from "./paper";
import { Risk } from "../portfolio/risk";

export default async function SimulatorPage({ searchParams }: { searchParams: Promise<{ buy?: string }> }) {
  const { buy } = await searchParams;
  const parsed = buy && /^\d{1,6}(\.\d{1,2})?$/.test(buy) ? Number(buy) : undefined;
  return <div className="mx-auto w-full max-w-[56rem] px-5 py-9">
    <h1 className="mb-5 text-3xl font-semibold tracking-tight">Simulator</h1>
    <Risk initialBuy={parsed}/>
    <Paper/>
  </div>;
}
