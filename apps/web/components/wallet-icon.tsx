import type { Wallet } from "@wallet-standard/base";
import { safeWalletIcon } from "@/lib/wallet-icon";

/** The wallet's own logo, or its initial when the wallet supplies none that can be shown safely. */
export function WalletIcon({ wallet, size = 24 }: { wallet: Pick<Wallet, "name" | "icon">; size?: number }) {
  const src = safeWalletIcon(wallet.icon);
  const style = { width: size, height: size };
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" aria-hidden="true" style={style} className="shrink-0 rounded-md" />
  ) : (
    <span
      aria-hidden="true"
      style={style}
      className="inline-flex shrink-0 items-center justify-center rounded-md bg-canvas/25 text-xs font-bold"
    >
      {wallet.name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
