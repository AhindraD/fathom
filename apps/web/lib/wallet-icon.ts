const MAX_LENGTH = 100_000;
const DATA_URI = /^data:image\/(?:svg\+xml|webp|png|gif);base64,[A-Za-z0-9+/]+={0,2}$/;

/**
 * Wallet Standard icons are provided by the wallet extension. Only a base64 image data URI of the
 * specified types and a bounded size is rendered, so a hostile registration cannot load a remote
 * resource or inject markup.
 */
export function safeWalletIcon(icon: string | undefined): string | null {
  return icon && icon.length <= MAX_LENGTH && DATA_URI.test(icon) ? icon : null;
}
