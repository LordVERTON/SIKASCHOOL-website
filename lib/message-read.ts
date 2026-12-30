/** Only acknowledge messages actually displayed; GET handlers remain read-only. */
export async function acknowledgeMessages(
  endpoint: string,
  messages: { id: string; senderId: string; isRead: boolean }[],
  memberId: string
) {
  const ids = messages
    .filter(message => !message.isRead && message.senderId !== memberId)
    .map(message => message.id);
  for (let offset = 0; offset < ids.length; offset += 2000) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageIds: ids.slice(offset, offset + 2000) }),
    });
    if (!response.ok)
      throw new Error('Impossible de marquer les messages comme lus');
  }
}
