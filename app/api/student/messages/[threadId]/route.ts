import { threadHandlers } from '@/lib/message-handlers';

export const { GET, POST, PATCH, DELETE } = threadHandlers('student');
