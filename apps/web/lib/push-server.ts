import { getAccounts } from "./accounts";
import { notifyOwner, type Sender } from "./push";
import { pushConfig, webPushSender } from "./push-sender";

let sender: Sender | null | undefined;

/** The production sender, or null when VAPID is not configured. */
export function getSender(): Sender | null {
  if (sender === undefined) {
    const config = pushConfig();
    sender = config ? webPushSender(config) : null;
  }
  return sender;
}

/** Notifier for alert runs: delivers a summary to the owner's subscribed browsers, or does nothing when push is off. */
export function ownerNotifier() {
  const send = getSender();
  const store = getAccounts();
  if (!send || !store) return undefined;
  return async (owner: string, events: Parameters<typeof notifyOwner>[3]) => notifyOwner(store.push, send, owner, events);
}
