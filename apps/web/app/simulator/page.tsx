import { Paper } from "./paper";
import { Risk } from "../portfolio/risk";

export default function SimulatorPage(){
  return <div className="mx-auto w-full max-w-[56rem] px-5 py-9">
    <h1 className="mb-5 text-3xl font-semibold tracking-tight">Simulator</h1>
    <Risk/>
    <Paper/>
  </div>;
}
