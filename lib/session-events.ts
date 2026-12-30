export const SESSION_UPDATE_EVENT = 'sikaschool:sessions-updated';
export const SESSION_UPDATE_CHANNEL = 'sikaschool:sessions';

export function notifySessionUpdate() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(SESSION_UPDATE_EVENT));
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(SESSION_UPDATE_CHANNEL);
    channel.postMessage({ type: 'session' });
    channel.close();
  }
}
