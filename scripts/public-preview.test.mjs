import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './test-module.mjs';
import { NextRequest } from 'next/server.js';

function fixture() {
  const calls = [];
  const policy = loadModule(
    'lib/preview-policy.ts',
    {},
    {
      URL,
      fetch: async (url, options) => {
        calls.push({ url, options });
        return Response.json({ public: true });
      },
    }
  );
  return { ...policy, calls };
}
for (const path of [
  '/api/leads',
  '/api/sessions',
  '/api/webhooks/stripe',
  '/api/student/messages',
  '/api/admin/family-links',
  '/api/auth/login',
]) {
  test(`Public preview blocks ${path} without any outbound call`, async () => {
    const api = fixture();
    for (const method of ['GET', 'POST']) {
      const response = await api.publicPreviewResponse(
        new NextRequest('https://preview.example' + path, { method })
      );
      assert.equal(response.status, 503);
    }
    assert.equal(api.calls.length, 0);
  });
}
test('Public preview reads only public HTTP content and strips caller credentials', async () => {
  const api = fixture();
  const response = await api.publicPreviewResponse(
    new NextRequest('https://preview.example/api/faqs', {
      headers: { cookie: 'private', authorization: 'private' },
    })
  );
  assert.equal(response.status, 200);
  assert.equal(api.calls[0].url, 'https://sikaschool.com/api/faqs');
  assert.deepEqual(Object.keys(api.calls[0].options.headers), ['Accept']);
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
});
test('Preview private pages redirect to the public homepage', async () => {
  const api = fixture();
  for (const path of [
    '/auth/signin',
    '/student',
    '/family/calendar',
    '/tutor',
    '/class/1/live',
    '/live/1',
  ]) {
    const response = await api.publicPreviewResponse(
      new NextRequest('https://preview.example' + path)
    );
    assert.equal(response.status, 307);
    assert.equal(response.headers.get('location'), 'https://preview.example/');
  }
});
test('Preview server and browser modules cannot construct or access a database client', () => {
  let created = 0;
  const preview = loadModule(
    'lib/public-preview.ts',
    {},
    { process: { env: { NEXT_PUBLIC_PREVIEW_PUBLIC_ONLY: 'true' } } }
  );
  for (const path of ['lib/supabase.ts', 'lib/supabase-browser.ts']) {
    const api = loadModule(path, {
      'server-only': {},
      '@supabase/supabase-js': {
        createClient: () => {
          created++;
        },
      },
      '@/lib/public-preview': preview,
    });
    const client = api.supabaseAdmin ?? api.supabaseBrowser;
    assert.throws(() => client.from('profiles'), /indisponibles/);
  }
  assert.equal(created, 0);
});
test('Outside public previews, API dispatch leaves existing handler guards in charge', async () => {
  let authCalls = 0;
  const api = loadModule('proxy.ts', {
    '@/auth': {
      auth: async () => {
        authCalls++;
        return Response.json({ protected: true });
      },
    },
    '@/lib/public-preview': { isPublicPreview: false },
    '@/lib/preview-policy': {},
  });
  assert.equal(
    (
      await api.proxy(
        new NextRequest('https://sikaschool.example/api/leads'),
        {}
      )
    ).status,
    200
  );
  assert.equal(authCalls, 0);
  assert.equal(
    (await api.proxy(new NextRequest('https://sikaschool.example/student'), {}))
      .status,
    200
  );
  assert.equal(authCalls, 1);
});
