// Local browser check for accessibility fixes (skip link, landmarks, labels, mobile drawer).
// Uses local Supabase fixtures only, mocks every non-auth API call, and never touches production.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';
import nextEnv from '@next/env';

nextEnv.loadEnvConfig(process.cwd(), true);
const baseURL = process.argv[2] || 'https://localhost:3000';
assert.ok(
  ['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname),
  'Local app required'
);
assert.ok(
  ['localhost', '127.0.0.1'].includes(
    new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  ),
  'Local DB required'
);
const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
});
const output = 'artifacts/a11y-2027-01';
await mkdir(output, { recursive: true });
const report = {
  checkedAt: new Date().toISOString(),
  baseURL,
  checks: [],
  errors: [],
};
const fixtures = [];
const reply = (route, data, status = 200) =>
  route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(data),
  });

async function context(width) {
  const ctx = await browser.newContext({
    baseURL,
    ignoreHTTPSErrors: true,
    viewport: { width, height: 800 },
    reducedMotion: 'reduce',
  });
  ctx.on('page', page =>
    page.on('pageerror', error => report.errors.push(error.message))
  );
  return ctx;
}

async function account(role) {
  const email = `a11y-${randomUUID()}@example.invalid`;
  const password = `Test-${randomUUID()}!`;
  const { data, error } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { first_name: 'Recette', last_name: role },
  });
  if (error) throw new Error(`Local fixture creation failed: ${error.code}`);
  fixtures.push(data.user.id);
  const update = await db
    .from('profiles')
    .update({ role, is_active: true })
    .eq('id', data.user.id);
  assert.equal(update.error, null);
  return { id: data.user.id, email, password };
}

async function login(ctx, user) {
  const response = await ctx.request.post('/api/auth/login', {
    data: { email: user.email, password: user.password },
  });
  assert.equal(response.status(), 200, 'Local fixture login failed');
}

const tutorProfile = {
  id: 'fixture-tutor',
  firstName: 'Recette',
  lastName: 'Tuteur',
  fullName: 'Recette Tuteur',
  email: 'fixture@example.invalid',
  avatar: '',
  phone: '',
  address: '',
  city: '',
  postalCode: '',
  country: '',
  dateOfBirth: null,
  timezone: 'Europe/Paris',
  language: 'fr',
  bio: '',
  subjects: ['Mathématiques'],
  experienceYears: 1,
  preferences: { theme: 'light' },
  notifications: { email: true, push: false, sms: false },
  passwordUpdatedAt: null,
};

function mockApi(page) {
  return page.route('**/api/**', route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/api/auth/me' || pathname === '/api/auth/login')
      return route.continue();
    if (pathname === '/api/tutor/profile') return reply(route, tutorProfile);
    if (pathname === '/api/tutor/profile/2fa')
      return reply(route, { enabled: false, twilioConfigured: false });
    if (pathname === '/api/tutor-subjects')
      return reply(route, { subjects: [] });
    if (pathname === '/api/student/assigned-tutors')
      return reply(route, {
        tutors: [{ id: 'fixture-tutor', name: 'Recette Tuteur' }],
      });
    return reply(route, {
      notifications: [],
      sessions: [],
      threads: [],
      messages: [],
      students: [],
      users: [],
      payments: [],
      items: [],
    });
  });
}

async function assertOneMain(page, label) {
  assert.equal(await page.locator('main').count(), 1, `${label}: one main`);
  assert.equal(
    await page.locator('main').getAttribute('id'),
    'main-content',
    `${label}: main target id`
  );
}

async function assertNoOverflow(page, label) {
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth + 1
    ),
    false,
    `${label}: horizontal overflow`
  );
}

async function checkSkipLink(page, label) {
  await page.evaluate(() => {
    document.activeElement?.blur();
  });
  // The Next.js dev overlay portal can be the first tab stop in development only.
  for (let attempt = 0; attempt < 10; attempt++) {
    await page.keyboard.press('Tab');
    const inDevPortal = await page.evaluate(() => {
      const active = document.activeElement;
      return (
        !active ||
        active === document.body ||
        active.tagName.toLowerCase() === 'nextjs-portal' ||
        Boolean(active.closest('nextjs-portal')) ||
        active.getRootNode() !== document
      );
    });
    if (!inDevPortal) break;
  }
  const focused = await page.evaluate(() => ({
    text: document.activeElement?.textContent?.trim(),
    href: document.activeElement?.getAttribute('href'),
    box: document.activeElement?.getBoundingClientRect().width,
  }));
  assert.equal(
    focused.text,
    'Aller au contenu principal',
    `${label}: first tab stop`
  );
  assert.equal(focused.href, '#main-content', `${label}: skip link target`);
  assert.ok(focused.box > 0, `${label}: skip link visible on focus`);
  await page.keyboard.press('Enter');
  assert.equal(
    await page.evaluate(() => document.activeElement?.id),
    'main-content',
    `${label}: skip link focuses main`
  );
}

async function assertAccessibleNames(page, label) {
  const unnamed = await page.evaluate(() => {
    const controls = Array.from(
      document.querySelectorAll(
        'main input:not([type="hidden"]), main select, main textarea'
      )
    ).filter(element => element.getClientRects().length > 0);
    return controls
      .filter(element => {
        const labelledBy = element.getAttribute('aria-labelledby');
        const text = labelledBy
          ? document.getElementById(labelledBy)?.textContent?.trim()
          : '';
        const labels = Array.from(element.labels || [])
          .map(node => node.textContent?.trim())
          .filter(Boolean);
        return !(
          element.getAttribute('aria-label')?.trim() ||
          text ||
          labels.length > 0
        );
      })
      .map(element => element.outerHTML.slice(0, 120));
  });
  assert.deepEqual(unnamed, [], `${label}: unlabeled form controls`);
  const brokenLabels = await page.evaluate(() =>
    Array.from(document.querySelectorAll('main label[for]'))
      .filter(label => !document.getElementById(label.getAttribute('for')))
      .map(label => label.getAttribute('for'))
  );
  assert.deepEqual(brokenLabels, [], `${label}: labels without target`);
}

const report_md = [];
try {
  for (const width of [375, 320]) {
    const student = await account('STUDENT');
    const ctx = await context(width);
    await login(ctx, student);
    const page = await ctx.newPage();
    await mockApi(page);
    await page.goto('/student');
    await page.locator('main').waitFor();
    await assertOneMain(page, `student ${width}`);
    await assertNoOverflow(page, `student ${width}`);
    await checkSkipLink(page, `student ${width}`);

    const trigger = page.getByRole('button', { name: 'Ouvrir le menu' });
    assert.equal(
      await trigger.isVisible(),
      true,
      `student ${width}: menu trigger visible`
    );
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
    await trigger.focus();
    await page.keyboard.press('Enter');
    const drawer = page.getByRole('dialog', { name: 'Espace Étudiant' });
    await drawer.waitFor();
    assert.equal(await drawer.getAttribute('aria-modal'), 'true');
    const closeButton = drawer.getByRole('button', { name: 'Fermer le menu' });
    assert.equal(
      await closeButton.evaluate(el => document.activeElement === el),
      true,
      `student ${width}: focus moves into drawer`
    );
    for (let index = 0; index < 12; index++) {
      await page.keyboard.press('Tab');
      assert.equal(
        await page.evaluate(() =>
          document
            .getElementById('student-mobile-sidebar')
            ?.contains(document.activeElement)
        ),
        true,
        `student ${width}: focus stays in drawer`
      );
    }
    await page.keyboard.press('Shift+Tab');
    assert.equal(
      (await closeButton.evaluate(el => document.activeElement === el)) ===
        true ||
        (await page.evaluate(() =>
          document
            .getElementById('student-mobile-sidebar')
            ?.contains(document.activeElement)
        )),
      true
    );
    await page.keyboard.press('Escape');
    await drawer.waitFor({ state: 'hidden' });
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
    assert.equal(
      await trigger.evaluate(el => document.activeElement === el),
      true,
      `student ${width}: focus returns to trigger`
    );
    await page.screenshot({ path: `${output}/student-${width}.png` });

    const calendar = await ctx.newPage();
    await mockApi(calendar);
    await calendar.goto('/student/calendar');
    await calendar.locator('main').waitFor();
    await calendar.getByRole('button', { name: 'Nouvelle séance' }).click();
    await calendar
      .getByRole('heading', { name: 'Demander une séance' })
      .waitFor();
    await assertAccessibleNames(calendar, `student calendar ${width}`);
    for (const name of [
      'Tuteur',
      'Matière',
      'Durée (minutes)',
      'Date',
      'Heure',
    ]) {
      await calendar.getByLabel(name, { exact: true }).first().waitFor();
    }
    await calendar.screenshot({
      path: `${output}/calendar-modal-${width}.png`,
    });
    await ctx.close();
    report.checks.push(
      `student ${width}px: single main, skip link, drawer focus trap/Escape/return, calendar labels`
    );

    const tutor = await account('TUTOR');
    const tutorCtx = await context(width);
    await login(tutorCtx, tutor);
    const tutorHome = await tutorCtx.newPage();
    await mockApi(tutorHome);
    await tutorHome.goto('/tutor');
    await tutorHome.locator('main#main-content').waitFor();
    await tutorHome
      .getByRole('button', { name: /menu|Créer|Tableau de bord/i })
      .first()
      .waitFor({ state: 'attached' });
    await assertOneMain(tutorHome, `tutor ${width}`);
    await assertNoOverflow(tutorHome, `tutor ${width}`);
    await checkSkipLink(tutorHome, `tutor ${width}`);
    const tutorTrigger = tutorHome.getByRole('button', {
      name: 'Ouvrir le menu',
    });
    assert.equal(
      await tutorTrigger.isVisible(),
      true,
      `tutor ${width}: menu trigger visible`
    );
    assert.equal(await tutorTrigger.getAttribute('aria-expanded'), 'false');
    await tutorTrigger.focus();
    await tutorHome.keyboard.press('Enter');
    const tutorDrawer = tutorHome.getByRole('dialog', {
      name: /Espace (Tuteur|Administration)/,
    });
    await tutorDrawer.waitFor();
    assert.equal(await tutorDrawer.getAttribute('aria-modal'), 'true');
    const tutorClose = tutorDrawer.getByRole('button', {
      name: 'Fermer le menu',
    });
    assert.equal(
      await tutorClose.evaluate(el => document.activeElement === el),
      true,
      `tutor ${width}: focus moves into drawer`
    );
    for (let index = 0; index < 12; index++) {
      await tutorHome.keyboard.press('Tab');
      assert.equal(
        await tutorHome.evaluate(() =>
          document
            .getElementById('tutor-mobile-sidebar')
            ?.contains(document.activeElement)
        ),
        true,
        `tutor ${width}: focus stays in drawer`
      );
    }
    await tutorHome.keyboard.press('Escape');
    await tutorDrawer.waitFor({ state: 'hidden' });
    assert.equal(await tutorTrigger.getAttribute('aria-expanded'), 'false');
    assert.equal(
      await tutorTrigger.evaluate(el => document.activeElement === el),
      true,
      `tutor ${width}: focus returns to trigger`
    );
    await tutorHome.screenshot({ path: `${output}/tutor-${width}.png` });

    const messages = await tutorCtx.newPage();
    await mockApi(messages);
    await messages.goto('/tutor/messages');
    await messages.locator('main').waitFor();
    await messages.getByRole('button', { name: 'Nouveau message' }).click();
    await messages
      .getByRole('heading', { name: 'Nouvelle conversation' })
      .waitFor();
    await assertAccessibleNames(messages, `tutor messages ${width}`);
    await messages.getByLabel('Sujet', { exact: true }).waitFor();
    await messages.getByLabel('Message', { exact: true }).waitFor();
    await messages
      .getByRole('group', { name: 'Choisir des étudiants' })
      .waitFor();
    await messages.screenshot({
      path: `${output}/messages-modal-${width}.png`,
    });

    const profile = await tutorCtx.newPage();
    await mockApi(profile);
    await profile.goto('/tutor/profile');
    await profile.locator('main').waitFor();
    await assertOneMain(profile, `tutor profile ${width}`);
    await assertNoOverflow(profile, `tutor profile ${width}`);
    await assertAccessibleNames(profile, `tutor profile ${width}`);
    assert.equal(
      await profile.locator('#profile-avatar').getAttribute('aria-label'),
      'Changer la photo de profil',
      `tutor profile ${width}: avatar file input name`
    );
    const dangerField = profile.getByLabel('Supprimer le compte', {
      exact: true,
    });
    await dangerField.waitFor();
    assert.equal(await dangerField.getAttribute('id'), 'profile-danger-confirm');
    const dangerHelp = await profile
      .locator('#profile-danger-confirm-help')
      .textContent();
    assert.ok(
      dangerHelp?.includes('Tapez SUPPRIMER'),
      `tutor profile ${width}: deletion help text`
    );
    assert.equal(
      await dangerField.getAttribute('aria-describedby'),
      'profile-danger-confirm-help'
    );
    await profile.getByLabel('Prénom', { exact: true }).waitFor();
    await profile.getByLabel('Ville', { exact: true }).waitFor();
    await profile.getByLabel('Langue', { exact: true }).waitFor();
    await profile
      .getByRole('button', { name: 'Modifier', exact: true })
      .click();
    await profile.getByLabel('Mot de passe actuel', { exact: true }).waitFor();
    await profile.getByLabel('Nouveau mot de passe', { exact: true }).waitFor();
    await profile
      .getByLabel('Confirmer le mot de passe', { exact: true })
      .waitFor();
    await profile.getByRole('button', { name: 'Activer', exact: true }).click();
    await profile
      .getByLabel('Numéro de téléphone (SMS)', { exact: true })
      .waitFor();
    await profile.getByLabel('Code SMS', { exact: true }).waitFor();
    await profile.screenshot({ path: `${output}/profile-${width}.png` });
    await tutorCtx.close();
    report.checks.push(
      `tutor ${width}px: single main, skip link, drawer focus trap/Escape/return, messages and profile labels`
    );

    const parent = await account('PARENT');
    const familyCtx = await context(width);
    await login(familyCtx, parent);
    const family = await familyCtx.newPage();
    await mockApi(family);
    await family.goto('/family');
    await family.locator('main').waitFor();
    await assertOneMain(family, `family ${width}`);
    await assertNoOverflow(family, `family ${width}`);
    await checkSkipLink(family, `family ${width}`);
    await familyCtx.close();
    report.checks.push(`family ${width}px: single main, skip link`);
  }

  // Read-only inspection of the public /cgv page at desktop and mobile widths.
  report.cgv = [];
  for (const width of [1280, 375, 320]) {
    const ctx = await context(width);
    const page = await ctx.newPage();
    await page.goto('/cgv');
    await page.locator('main#main-content').waitFor();
    await assertOneMain(page, `cgv ${width}`);
    await assertNoOverflow(page, `cgv ${width}`);
    const audit = await page.evaluate(() => {
      const headerBottom =
        document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
      const headings = Array.from(
        document.querySelectorAll('main h1, main h2, main h3, main h4')
      ).map(heading => ({
        level: Number(heading.tagName[1]),
        text: heading.textContent.trim(),
      }));
      const links = Array.from(document.querySelectorAll('main a')).map(
        link => ({
          href: link.getAttribute('href'),
          text: link.textContent.trim(),
          width: Math.round(link.getBoundingClientRect().width),
        })
      );
      const overflowing = Array.from(document.querySelectorAll('main *'))
        .filter(element => {
          const box = element.getBoundingClientRect();
          return box.width > 0 && box.right > innerWidth + 1;
        })
        .map(element => element.tagName.toLowerCase());
      const firstHeading = document
        .querySelector('main h1')
        ?.getBoundingClientRect();
      return {
        headings,
        links,
        overflowing,
        h1Top: Math.round(firstHeading?.top ?? 0),
        headerBottom: Math.round(headerBottom),
      };
    });
    assert.equal(audit.headings[0]?.level, 1, `cgv ${width}: h1 first`);
    assert.equal(
      audit.headings.filter(heading => heading.level === 1).length,
      1,
      `cgv ${width}: one h1`
    );
    for (let index = 1; index < audit.headings.length; index++) {
      assert.ok(
        audit.headings[index].level - audit.headings[index - 1].level <= 1,
        `cgv ${width}: skipped heading level at "${audit.headings[index].text}"`
      );
    }
    assert.deepEqual(audit.overflowing, [], `cgv ${width}: elements overflow`);
    for (const link of audit.links) {
      assert.ok(link.text.length > 0, `cgv ${width}: link without text`);
      assert.ok(
        link.href && (link.href.startsWith('/') || link.href.startsWith('mailto:')),
        `cgv ${width}: unexpected link ${link.href}`
      );
      assert.ok(link.width > 0, `cgv ${width}: zero-width link ${link.href}`);
    }
    assert.ok(
      audit.h1Top >= audit.headerBottom,
      `cgv ${width}: header overlaps h1 (${audit.h1Top} < ${audit.headerBottom})`
    );
    await page.screenshot({ path: `${output}/cgv-${width}.png`, fullPage: true });
    report.cgv.push({ width, ...audit });
    report.checks.push(
      `cgv ${width}px: one main, heading outline, links, no overflow`
    );
    await ctx.close();
  }
  assert.deepEqual(report.errors, [], 'Browser runtime errors');
} finally {
  await browser.close();
  for (const id of fixtures) {
    const { error } = await db.auth.admin.deleteUser(id);
    if (error) report.errors.push(`Fixture cleanup failed: ${error.code}`);
  }
  await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2));
}
assert.deepEqual(report.errors, []);
process.stdout.write(
  `${report.checks.length} browser accessibility scenarios passed; screenshots: ${output}\n`
);
void report_md;
