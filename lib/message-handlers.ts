import 'server-only';
import { AccessError, accessErrorResponse } from '@/lib/api-access';
import {
  messageActor,
  listThreads,
  createThread,
  readThread,
  sendMessage,
  renameThread,
  deleteThread,
  markThreadRead,
  type MessageSpace,
} from '@/lib/message-access';

const json = (body: unknown) =>
  Response.json(body, { headers: { 'Cache-Control': 'no-store' } });
async function body(request: Request) {
  try {
    return await request.json();
  } catch {
    throw new AccessError(400, 'Corps JSON invalide');
  }
}
type Context = { params: Promise<{ threadId: string }> };

export function collectionHandlers(space: MessageSpace) {
  return {
    GET: async (request: Request) => {
      try {
        return json(await listThreads(await messageActor(request, space)));
      } catch (error) {
        return accessErrorResponse(error);
      }
    },
    POST: async (request: Request) => {
      try {
        const actor = await messageActor(request, space);
        return json(await createThread(actor, await body(request)));
      } catch (error) {
        return accessErrorResponse(error);
      }
    },
  };
}

export function threadHandlers(space: MessageSpace) {
  return {
    GET: async (request: Request, context: Context) => {
      try {
        const actor = await messageActor(request, space);
        return json(await readThread(actor, (await context.params).threadId));
      } catch (error) {
        return accessErrorResponse(error);
      }
    },
    POST: async (request: Request, context: Context) => {
      try {
        const actor = await messageActor(request, space);
        return json(
          await sendMessage(
            actor,
            (await context.params).threadId,
            await body(request)
          )
        );
      } catch (error) {
        return accessErrorResponse(error);
      }
    },
    PATCH: async (request: Request, context: Context) => {
      try {
        const actor = await messageActor(request, space);
        return json(
          await renameThread(
            actor,
            (await context.params).threadId,
            await body(request)
          )
        );
      } catch (error) {
        return accessErrorResponse(error);
      }
    },
    DELETE: async (request: Request, context: Context) => {
      try {
        const actor = await messageActor(request, space);
        return json(await deleteThread(actor, (await context.params).threadId));
      } catch (error) {
        return accessErrorResponse(error);
      }
    },
  };
}

export function readHandler(space: MessageSpace) {
  return async (request: Request, context: Context) => {
    try {
      const actor = await messageActor(request, space);
      return json(
        await markThreadRead(
          actor,
          (await context.params).threadId,
          await body(request)
        )
      );
    } catch (error) {
      return accessErrorResponse(error);
    }
  };
}
