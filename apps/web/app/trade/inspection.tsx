"use client";

import { useState } from "react";
import { assets,type Asset } from "@fathom/execution";
import type { inspect } from "@fathom/execution/inspect";
import { formatUnits } from "@fathom/contracts";

type Report=Awaited<ReturnType<typeof inspect>>;

export function Inspection({asset,amount}:{asset:Asset;amount:string}){
  const [address,setAddress]=useState("");
  const [result,setResult]=useState<Report>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function review(){
    setBusy(true);setError("");setResult(undefined);
    try {
      const response=await fetch("/api/inspect",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({network:"mainnet",asset,amount,wallet:address.trim()})});
      if(!response.ok){
        setError(response.status===400?"Check your public address and amount.":response.status===429?
          "Wait a few seconds before retrying.":"Route unavailable or unsupported. Inspection blocked.");
        return;
      }
      setResult(await response.json());
    } catch {setError("Inspection unavailable. Nothing was submitted.");}
    finally{setBusy(false);}
  }
  return <section className="mb-8 rounded-2xl border border-line bg-surface p-5" aria-label="Unsigned inspection">
    <h2 className="text-xl font-semibold">Simulate a mainnet route</h2>
    <p className="my-3 text-sm text-ink-2">Check a separate direct Raydium CLMM build for {amount || "—"} {asset}. This sends a public address to Jupiter and Helius. Results can differ from the best quote above. No signing or submission.</p>
    <label className="text-sm">Mainnet public address
      <input autoComplete="off" spellCheck={false} maxLength={44} value={address} disabled={busy}
        onChange={e=>{setAddress(e.target.value);setResult(undefined);setError("");}}
        className="my-2 block w-full rounded-lg border border-line bg-white p-3 font-mono text-xs"/>
    </label>
    <button className="cursor-pointer rounded-lg bg-brand-deep px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
      disabled={busy||!address.trim()||!amount} onClick={review}>{busy?"Inspecting…":"Inspect unsigned build"}</button>
    {error && <p role="alert" className="mt-3 text-sm">{error}</p>}
    {result && <div role="status" className="mt-4 space-y-2 break-words text-sm">
      <p className="font-semibold">{result.status==="simulated"?"Simulation snapshot · Review only":"Simulation failed · Blocked"}</p>
      <p>Slot {result.slot} · {result.instructions} instructions · {result.tables} lookup tables</p>
      <p>Minimum {formatUnits(result.minimumRaw,assets[result.output].decimals)} {result.output} · Network fee {formatUnits(result.feeLamports,9)} SOL</p>
      {result.status==="simulated"?<>
        <p>After simulation · {formatUnits(result.remainingSol,9)} SOL and {formatUnits(result.remainingUsdc,6)} USDC</p>
        <p>Account rent increase · {formatUnits(result.rentLamports,9)} SOL</p>
      </>:<p>Balances and output could not be verified. Check mainnet funds and existing token accounts.</p>}
      <details><summary className="cursor-pointer">Message fingerprint</summary>
        <p className="break-all font-mono text-xs">{result.messageHash}</p>
        <p>Last valid block height {result.lastValidBlockHeight}</p>
      </details>
    </div>}
  </section>;
}
