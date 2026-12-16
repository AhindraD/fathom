"use client";
import { useEffect, useState } from "react";
import { getWallets } from "@wallet-standard/app";
import type { Wallet } from "@wallet-standard/base";
import type { StandardConnectFeature, StandardEventsFeature, StandardDisconnectFeature } from "@wallet-standard/features";
import type { Balances, NativeReceipt } from "@fathom/solana";
import { Holdings, type ValuationResult } from "./holdings";
import { LedgerPanel } from "./ledger";
import { PhoenixAccount } from "./phoenix";
import { WalletIcon } from "@/components/wallet-icon";

type Features = StandardConnectFeature & StandardEventsFeature & Partial<StandardDisconnectFeature>;
type Session = {owner:string; wallet?:Wallet};
const button = "inline-flex cursor-pointer items-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-canvas disabled:opacity-50";

export function WalletPanel() {
  const [network,setNetwork] = useState("devnet");
  const [wallets,setWallets] = useState<readonly Wallet[]>([]);
  const [entry,setEntry] = useState("");
  const [session,setSession] = useState<Session>();
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const wallet = session?.wallet;

  useEffect(()=>{
    const registry = getWallets();
    const update = () => setWallets(registry.get().filter(w =>
      w.chains.some(c=>c==="solana:"+network) && w.features["standard:connect"] && w.features["standard:events"]));
    update();
    const off = [registry.on("register",update), registry.on("unregister",update)];
    return ()=>off.forEach(fn=>fn());
  },[network]);

  useEffect(()=>{
    if (!wallet) return;
    const features = wallet.features as Features;
    return features["standard:events"].on("change", ({accounts,chains})=>{
      if (!accounts && !chains) return;
      const account = (accounts ?? wallet.accounts)[0];
      if (!account?.chains.some(c=>c==="solana:"+network) || (chains && !chains.some(c=>c==="solana:"+network))) {
        setSession(undefined);
        setError("Account disconnected or network changed.");
      } else setSession({wallet, owner:account.address});
    });
  },[wallet,network]);

  async function connect(w:Wallet) {
    setSession(undefined);
    setError("");
    setBusy(true);
    try {
      const { accounts } = await (w.features as Features)["standard:connect"].connect();
      if (!accounts[0]?.chains.some(c=>c==="solana:"+network)) throw Error();
      setSession({wallet:w, owner:accounts[0].address});
    } catch { setError("Connection canceled or network unsupported."); }
    finally { setBusy(false); }
  }

  return <section className="my-5 rounded-2xl border border-line bg-surface p-5">
    <h2 className="text-xl font-semibold">Read-only balances</h2>
    <p className="my-3 text-sm text-ink-2">Look up a public address or connect a wallet. No signing or trading. Devnet funds have no real value.</p>
    <form className="flex flex-wrap gap-2" onSubmit={e=>{
      e.preventDefault(); setError(""); setSession({owner:entry.trim()}); setEntry("");
    }}>
      <select aria-label="Network" className="rounded-lg border border-line bg-field p-2 text-ink" disabled={busy || !!wallet} value={network}
        onChange={e=>{setSession(undefined);setError("");setNetwork(e.target.value);}}>
        <option value="devnet">Devnet</option><option value="mainnet">Mainnet</option>
      </select>
      <input aria-label="Public address" placeholder="Solana public address" autoComplete="off" required maxLength={44}
        className="min-w-0 grow rounded-lg border border-line bg-field p-3 text-sm text-ink" value={entry}
        disabled={busy || !!wallet} onChange={e=>setEntry(e.target.value)}/>
      <button className={button} disabled={busy || !!wallet || !entry.trim()}>Look up</button>
    </form>
    <div className="mt-3 flex flex-wrap gap-2">
      {!wallet && wallets.map(w=><button key={w.name} className={button} disabled={busy} onClick={()=>connect(w)}><WalletIcon wallet={w}/>Connect {w.name}</button>)}
      {!wallet && !wallets.length && <p className="text-xs text-ink-2">No compatible wallet detected. Public lookup is available.</p>}
      {session && <button className={button} onClick={()=>{
        setSession(undefined);
        if (wallet) void (wallet.features as Features)["standard:disconnect"]?.disconnect().catch(()=>setError("View cleared. Check wallet permissions."));
      }}>{wallet?"Disconnect":"Clear address"}</button>}
    </div>
    {error && <p role="alert">{error}</p>}
    {session && <Readout key={network+session.owner} owner={session.owner} network={network}/>}
  </section>;
}

function Readout({owner,network}:{owner:string;network:string}) {
  const [data,setData] = useState<Balances & {valuation:ValuationResult}>();
  const [message,setMessage] = useState("Reading finalized balances…");
  useEffect(()=>{
    const controller = new AbortController();
    async function load() {
      const response = await fetch("/api/balances",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({owner,network}),signal:controller.signal});
      if (!response.ok) {
        setMessage(response.status===400?"Invalid Solana address.":response.status===429?"Too many reads. Try again later.":"Balances unavailable. Check network and RPC access.");
        return;
      }
      const result = await response.json();
      if(result.owner!==owner) throw Error();
      setData(result);
    }
    load().catch(()=>{if(!controller.signal.aborted)setMessage("Balance lookup failed.");});
    return ()=>controller.abort();
  },[owner,network]);
  return <div className="mt-5 border-t border-line pt-4">
    <p className="break-all font-mono text-xs">{network} · {owner}</p>
    {!data?<p role="status">{message}</p>:<>
      <p className="my-3 text-2xl font-semibold">{data.sol} SOL</p>
      <p className="text-xs">Finalized snapshot · Token quantities before display multipliers</p>
      {data.valuation && <Holdings valuation={data.valuation}/>}
      {!data.tokens.length && <p>No token accounts</p>}
      {network==="devnet" && <LedgerPanel owner={owner}/>}
      <Activity owner={owner} network={network}/>
      {network==="mainnet" && <PhoenixAccount owner={owner}/>}
      {data.tokens.map(t=><div key={t.mint} className="mt-3 border-t border-line pt-3 text-sm">
        <strong>{t.amount} · {t.program}</strong><p className="break-all font-mono text-xs">{t.mint}</p>
      </div>)}
    </>}
  </div>;
}

function Activity({owner,network}:{owner:string;network:string}){
  const [receipt,setReceipt]=useState<NativeReceipt>();
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  async function lookup(){
    setBusy(true);setReceipt(undefined);setMessage("");
    try {
      const response=await fetch("/api/balances",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({owner,network,view:"receipt"}),
      });
      if(!response.ok) throw Error();
      const data=await response.json();
      if(!data) setMessage("No finalized transactions found.");
      else if(data.owner===owner) setReceipt(data);
      else throw Error();
    } catch {setMessage("Finalized receipt unavailable.");}
    finally {setBusy(false);}
  }
  return <section aria-label="Finalized activity" className="mt-4 rounded-xl border border-line bg-field p-4 text-sm">
    <button className="cursor-pointer font-semibold text-brand underline" disabled={busy} onClick={lookup}>
      {busy?"Checking…":"Check latest finalized transaction"}
    </button>
    {message && <p role="status">{message}</p>}
    {receipt && <div className="mt-3 space-y-2">
      <p>{receipt.failed?"Failed":"Succeeded"} · Slot {receipt.slot}</p>
      <p className="font-mono">{receipt.net} SOL net</p>
      <p>{receipt.before} SOL before · {receipt.after} SOL after</p>
      <p>Network fee {receipt.feeLamports} lamports · {receipt.paidByOwner?"Paid by this account":"Paid by another account"}</p>
      <p className="text-xs">Native SOL only. Net change includes any fee paid by this account. Token movements are excluded.</p>
      <a className="inline-block text-brand underline" target="_blank" rel="noreferrer"
        href={"https://explorer.solana.com/tx/"+encodeURIComponent(receipt.signature)+(network==="devnet"?"?cluster=devnet":"")}>View on Solana Explorer</a>
    </div>}
  </section>;
}
