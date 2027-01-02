import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../', import.meta.url);
const read = path =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

function sourceFiles(directory) {
  const files = [];
  for (const entry of readdirSync(
    new URL(`../${directory}`, import.meta.url)
  )) {
    const relative = join(directory, entry).replaceAll('\\', '/');
    const full = new URL(`../${relative}`, import.meta.url);
    if (statSync(full).isDirectory()) files.push(...sourceFiles(relative));
    else if (relative.endsWith('.tsx')) files.push(relative);
  }
  return files;
}

test('Student, family and tutor pages do not render nested main landmarks', () => {
  const pages = ['app/student', 'app/family', 'app/tutor', 'components/Common'];
  for (const directory of pages) {
    for (const file of sourceFiles(directory)) {
      const source = read(file);
      assert.equal(
        /<main[\s>]|<\/main>/.test(source),
        false,
        `${file} must not render a main landmark inside the layout main`
      );
    }
  }
});

test('Student, family and tutor layouts expose one focusable main and a skip link', () => {
  for (const file of [
    'components/Student/StudentLayout.tsx',
    'components/Tutor/TutorLayout.tsx',
  ]) {
    const source = read(file);
    assert.equal(
      (source.match(/<main[\s>]/g) || []).length,
      1,
      `${file}: one main`
    );
    assert.match(
      source,
      /<main id="main-content" tabIndex=\{-1\}/,
      `${file}: focusable main`
    );
    assert.match(source, /<SkipLink \/>/, `${file}: skip link rendered`);
    assert.match(
      source,
      /import SkipLink from '\.\.\/Accessibility\/SkipLink'/,
      `${file}: skip link imported`
    );
  }
  assert.match(
    read('components/Accessibility/SkipLink.tsx'),
    /href="#main-content"/
  );
});

for (const [file, prefix] of [
  ['components/Student/StudentLayout.tsx', 'student'],
  ['components/Tutor/TutorLayout.tsx', 'tutor'],
]) {
  test(`${prefix} mobile drawer has dialog semantics, Escape and focus trap`, () => {
    const source = read(file);
    assert.match(source, /role="dialog"/);
    assert.match(source, /aria-modal="true"/);
    assert.match(
      source,
      new RegExp(`aria-labelledby="${prefix}-mobile-sidebar-title"`)
    );
    assert.match(source, /aria-label="Fermer le menu"/);
    assert.match(source, /aria-expanded=\{sidebarOpen\}/);
    assert.match(
      source,
      new RegExp(`aria-controls="${prefix}-mobile-sidebar"`)
    );
    assert.match(source, /event\.key === 'Escape'/);
    assert.match(source, /event\.key !== 'Tab'/);
    assert.match(source, /trigger\.focus\(\)/);
  });
}

function assertLabelsLinked(source, pairs, file) {
  for (const [labelText, id] of pairs) {
    const escaped = labelText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.match(
      source,
      new RegExp(`htmlFor="${id}"[^>]*>\\s*${escaped}`),
      `${file}: label "${labelText}" points to ${id}`
    );
  }
}

test('Tutor messages labels are linked to their fields', () => {
  const source = read('app/tutor/messages/page.tsx');
  assertLabelsLinked(
    source,
    [
      ['Sujet', 'tutor-message-subject'],
      ['Message', 'tutor-message-content'],
    ],
    'app/tutor/messages/page.tsx'
  );
  assert.match(source, /id="tutor-message-subject"/);
  assert.match(source, /id="tutor-message-content"/);
  assert.match(source, /<legend[^>]*>\s*Choisir des étudiants\s*<\/legend>/);
});

test('Student calendar session request labels are linked to their fields', () => {
  const source = read('app/student/calendar/page.tsx');
  assertLabelsLinked(
    source,
    [
      ['Tuteur', 'session-tutor'],
      ['Matière', 'session-subject'],
      ['Durée (minutes)', 'session-duration'],
      ['Date', 'session-date'],
      ['Heure', 'session-time'],
    ],
    'app/student/calendar/page.tsx'
  );
  for (const id of [
    'session-tutor',
    'session-subject',
    'session-duration',
    'session-date',
    'session-time',
  ]) {
    assert.match(source, new RegExp(`id="${id}"`));
  }
});

test('Tutor profile labels are linked to their fields', () => {
  const source = read('app/tutor/profile/page.tsx');
  for (const id of [
    'profile-first-name',
    'profile-last-name',
    'profile-email',
    'profile-phone',
    'profile-city',
    'profile-bio',
  ]) {
    assert.match(source, new RegExp(`htmlFor="${id}"`), `label for ${id}`);
    assert.match(source, new RegExp(`id="${id}"`), `field ${id}`);
  }
  assert.match(source, /htmlFor=\{`pref-\$\{pref\.id\}`\}/);
  assert.match(source, /id=\{`pref-\$\{pref\.id\}`\}/);
  assert.match(source, /htmlFor=\{`notification-\$\{setting\.id\}`\}/);
  assert.match(source, /id=\{`notification-\$\{setting\.id\}`\}/);
  for (const [label, id] of [
    ['Mot de passe actuel', 'profile-current-password'],
    ['Nouveau mot de passe', 'profile-new-password'],
    ['Confirmer le mot de passe', 'profile-confirm-password'],
    ['Numéro de téléphone \\(SMS\\)', 'profile-2fa-phone'],
    ['Code SMS', 'profile-2fa-code'],
  ]) {
    assert.match(source, new RegExp(`htmlFor="${id}"`), `label for ${label}`);
    assert.match(source, new RegExp(`id="${id}"`), `field ${id}`);
  }
  assert.equal(
    /placeholder="(Mot de passe|Nouveau mot de passe|Confirmer le mot de passe|Numéro|Code SMS)/.test(
      source
    ),
    false
  );
  assert.match(
    source,
    /id="profile-avatar"[^>]*type="file"[^>]*aria-label="Changer la photo de profil"/,
    'avatar file input has an accessible name'
  );
  assert.match(
    source,
    /htmlFor="profile-danger-confirm"[^>]*>\s*Supprimer le compte\s*<\/label>/,
    'account deletion label points to its field'
  );
  assert.match(source, /id="profile-danger-confirm"/);
  assert.match(
    source,
    /<input(?:(?!\/>)[\s\S])*?id="profile-danger-confirm"(?:(?!\/>)[\s\S])*?aria-describedby="profile-danger-confirm-help"/,
    'account deletion field references its help text'
  );
  assert.match(source, /id="profile-danger-confirm-help"/);
  assert.ok(root);
});
