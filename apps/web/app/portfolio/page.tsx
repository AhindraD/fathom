import { Risk } from "./risk";
import { Preview } from "./preview";
import { WalletPanel } from "./wallet";

export default function PortfolioPage() {
  return <div className="mx-auto w-full max-w-[56rem] px-5 py-9">
    <h1 className="text-3xl font-semibold tracking-tight">Portfolio</h1>
    <WalletPanel/>
    <Preview/>
    <Risk compact/>
  </div>;
}
