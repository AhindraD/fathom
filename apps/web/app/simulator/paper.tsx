"use client";
import { useEffect,useState } from "react";
import { replay, type Step } from "@fathom/portfolio";
import { samples } from "@/lib/fixtures/discovery";

const storageKey="fathom.paper.synthetic-sol-dec26.v1";
const prices=samples[0].prices;
const button="cursor-pointer rounded-xl bg-brand-deep px-4 py-3 text-sm font-semibold text-white disabled:opacity-50";

export function Paper() {
  const [book,setBook]=useState(()=>replay(prices,[]));
  const [ready,setReady]=useState(false);
  const [units,setUnits]=useState("1");
  const [message,setMessage]=useState("");
  useEffect(()=>{
    try { setBook(replay(prices,JSON.parse(localStorage.getItem(storageKey)??"[]"))); }
    catch { setMessage("Saved practice history unavailable. Starting with virtual cash."); }
    setReady(true);
  },[]);
  function apply(steps:Step[]) {
    try {
      const next=replay(prices,steps);
      setBook(next);
      setMessage("");
      try { localStorage.setItem(storageKey,JSON.stringify(next.steps)); }
      catch { setMessage("Browser storage unavailable. Progress is temporary."); }
    } catch {setMessage("Check available virtual funds and enter a positive whole SOL amount.");}
  }
  return <section aria-label="Paper trading" className="mb-8 rounded-2xl border border-line bg-surface p-5">
    <h2 className="text-xl font-semibold">Paper trading · SOL</h2>
    <p className="mt-2 text-sm text-ink-2">Separate $1,000 virtual account · Synthetic Dec 2026 prices at 00:00 UTC. Each order fills the following day with 0.2% adverse slippage and a 0.1% fee. No wallet required.</p>
    <div aria-live="polite" className="my-5 rounded-xl bg-white p-4">
      <p>Dec {book.day} · SOL ${book.mark}</p>
      <p className="my-1 font-mono text-2xl">${book.value}</p>
      <p className="text-sm">Cash ${book.cash} · {book.units} SOL · P&amp;L {book.gain} USD</p>
      {book.done && <p>End of sample</p>}
    </div>
    <fieldset disabled={!ready||book.done} className="flex flex-wrap items-end gap-2">
      <label className="text-sm">Whole SOL<input type="number" min="1" step="1" className="block w-24 rounded-lg border border-line bg-white p-3" value={units} onChange={e=>setUnits(e.target.value)}/></label>
      {(["buy","sell"] as const).map(side=><button key={side} className={button} onClick={()=>apply([...book.steps,{side,units:Number(units)}])}>Paper {side}</button>)}
      <button className={button} onClick={()=>apply([...book.steps,null])}>Next day</button>
    </fieldset>
    {message && <p role="alert" className="mt-3 text-sm">{message}</p>}
    <ol className="mt-4 text-sm">{book.fills.map(f=><li key={f.day} className="border-t border-line py-2">Dec {f.day} · {f.side} {f.units} SOL at ${f.price} · Fee ${f.fee}</li>)}</ol>
    <button disabled={!ready} className="mt-3 cursor-pointer text-sm text-brand underline" onClick={()=>apply([])}>Reset virtual account</button>
  </section>;
}
