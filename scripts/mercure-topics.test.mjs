import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './test-module.mjs';

const topics = loadModule('lib/mercure-topics.ts');
const hubUrl = 'https://hub.example.test/.well-known/mercure';

function setup() {
  const effects = [];
  const sources = [];
  const publications = [];
  class EventSourceMock {
    constructor(url, options) {
      this.url = url;
      this.options = options;
      sources.push(this);
    }
    close() {
      this.closed = true;
    }
  }
  const client = loadModule(
    'hooks/useMercure.ts',
    {
      '@/lib/mercure-topics': topics,
      react: {
        useEffect: effect => effects.push(effect),
        useRef: current => ({ current }),
      },
    },
    {
      process: { env: { NEXT_PUBLIC_MERCURE_URL: hubUrl } },
      URL,
      EventSource: EventSourceMock,
    }
  );
  const server = loadModule(
    'lib/mercure.ts',
    {
      '@/lib/mercure-topics': topics,
    },
    {
      process: {
        env: { MERCURE_URL: hubUrl, MERCURE_PUBLISHER_JWT: 'test-publisher' },
      },
      URLSearchParams,
      fetch: async (url, options) => {
        publications.push({ url, options });
        return { ok: true };
      },
    }
  );
  return { client, server, effects, sources, publications };
}

test('Mercure publication and browser subscription use the same .com topics and configured hub', async () => {
  const api = setup();
  const messages = [];
  const expectedTopics = [
    'https://sikaschool.com/realtime/users/user-test',
    'https://sikaschool.com/realtime/messages/threads/thread-test',
  ];
  api.client.useMercure({
    topics: [
      api.client.mercureUserTopic('user-test'),
      api.client.mercureThreadTopic('thread-test'),
      api.client.mercureUserTopic('user-test'),
    ],
    onMessage: event => messages.push(JSON.parse(event.data)),
  });
  const cleanups = api.effects.map(effect => effect()).filter(Boolean);
  assert.equal(api.sources.length, 1);
  const source = api.sources[0];
  const subscription = new URL(source.url);
  assert.equal(subscription.origin + subscription.pathname, hubUrl);
  assert.deepEqual(subscription.searchParams.getAll('topic'), expectedTopics);
  assert.equal(source.options.withCredentials, true);

  await api.server.publishMercureUpdate(
    [
      api.server.mercureUserTopic('user-test'),
      api.server.mercureThreadTopic('thread-test'),
      api.server.mercureUserTopic('user-test'),
    ],
    { type: 'message', action: 'created', threadId: 'thread-test' }
  );
  assert.equal(api.publications.length, 1);
  const publication = api.publications[0];
  assert.equal(publication.url, hubUrl);
  assert.equal(publication.options.method, 'POST');
  assert.deepEqual(publication.options.body.getAll('topic'), expectedTopics);
  source.onmessage({ data: publication.options.body.get('data') });
  assert.equal(messages.length, 1);
  assert.equal(messages[0].threadId, 'thread-test');
  assert.equal(messages[0].action, 'created');
  assert.ok(messages[0].timestamp);
  cleanups.forEach(cleanup => cleanup());
  assert.equal(source.closed, true);
});

test('User updates filter empty recipients and deduplicate .com topics', async () => {
  const api = setup();
  await api.server.publishUserMercureUpdate(
    ['user-test', '', 'user-test', 'other-user'],
    {
      type: 'notification',
      action: 'read',
    }
  );
  assert.equal(api.publications.length, 1);
  assert.deepEqual(api.publications[0].options.body.getAll('topic'), [
    'https://sikaschool.com/realtime/users/user-test',
    'https://sikaschool.com/realtime/users/other-user',
  ]);
});

test('Disabled subscriptions do not open a hub connection', () => {
  const api = setup();
  api.client.useMercure({
    enabled: false,
    topics: [api.client.mercureUserTopic('user-test')],
    onMessage() {},
  });
  api.effects.forEach(effect => effect());
  assert.equal(api.sources.length, 0);
});
