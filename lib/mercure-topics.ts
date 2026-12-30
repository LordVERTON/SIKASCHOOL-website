// Shared by Mercure publishers and subscribers so their topic namespace stays identical.
const TOPIC_ORIGIN = "https://sikaschool.com";

export function mercureUserTopic(userId: string) {
  return `${TOPIC_ORIGIN}/realtime/users/${userId}`;
}

export function mercureThreadTopic(threadId: string) {
  return `${TOPIC_ORIGIN}/realtime/messages/threads/${threadId}`;
}
