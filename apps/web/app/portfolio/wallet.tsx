"use client";
import { useEffect, useState } from "react";
import { getWallets } from "@wallet-standard/app";
import type { Wallet } from "@wallet-standard/base";
import type { StandardConnectFeature, StandardEventsFeature, StandardDisconnectFeature } from "@wallet-standard/features";
import type { Balances } from "@fathom/solana";

type Features = StandardConnectFeature & StandardEventsFeature & Partial<StandardDisconnectFeature>;
type Session = {owner:string; wallet?:Wallet};
const button = "cursor-pointer rounded-xl bg-brand-deep px-4 py-3 text-sm font-semibold text-white disabled:opacity-50";

export function WalletPanel() {
  const [network,setNetwork] = useState("mainnet");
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
      <select aria-label="Network" className="rounded-lg border border-line p-2" disabled={busy || !!wallet} value={network}
        onChange={e=>{setSession(undefined);setError("");setNetwork(e.target.value);}}>
        <option value="mainnet">Mainnet</option><option value="devnet">Devnet</option>
      </select>
      <input aria-label="Public address" placeholder="Solana public address" autoComplete="off" required maxLength={44}
        className="min-w-0 grow rounded-lg border border-line bg-white p-3 text-sm" value={entry}
        disabled={busy || !!wallet} onChange={e=>setEntry(e.target.value)}/>
      <button className={button} disabled={busy || !!wallet || !entry.trim()}>Look up</button>
    </form>
    <div className="mt-3 flex flex-wrap gap-2">
      {!wallet && wallets.map(w=><button key={w.name} className={button} disabled={busy} onClick={()=>connect(w)}>Connect {w.name}</button>)}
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
  const [data,setData] = useState<Balances>();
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
      {!data.tokens.length && <p>No token accounts</p>}
      {data.tokens.map(t=><div key={t.mint} className="mt-3 border-t border-line pt-3 text-sm">
        <strong>{t.amount} · {t.program}</strong><p className="break-all font-mono text-xs">{t.mint}</p>
      </div>)}
    </>}
  </div>;
}
