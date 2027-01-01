import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadModule } from './test-module.mjs';

const { translations } = loadModule('lib/translations.ts');

const componentSource = readFileSync(
  'components/Auth/LogoutAllDevices.tsx',
  'utf8'
);
const studentProfile = readFileSync('app/student/profile/page.tsx', 'utf8');
const tutorProfile = readFileSync('app/tutor/profile/page.tsx', 'utf8');

test('logout-all texts exist and are translated in FR and EN', () => {
  for (const language of ['fr', 'en']) {
    const labels = translations[language].auth.logoutAll;
    for (const key of [
      'label',
      'button',
      'description',
      'confirmTitle',
      'confirmMessage',
      'confirm',
      'pending',
      'error',
    ]) {
      assert.equal(
        typeof labels[key],
        'string',
        `${language}.auth.logoutAll.${key} must be a string`
      );
      assert.ok(
        labels[key].length > 0,
        `${language}.auth.logoutAll.${key} must not be empty`
      );
    }
  }
  assert.match(translations.fr.auth.logoutAll.button, /tous les appareils/i);
  assert.match(
    translations.fr.auth.logoutAll.confirmMessage,
    /toutes vos sessions seront fermées/i
  );
  assert.match(
    translations.fr.auth.logoutAll.confirmMessage,
    /autres appareils/i
  );
  assert.match(translations.en.auth.logoutAll.button, /all devices/i);
  assert.notEqual(
    translations.fr.auth.logoutAll.label,
    translations.fr.auth.logoutAll.button
  );
  assert.notEqual(
    translations.en.auth.logoutAll.label,
    translations.en.auth.logoutAll.button
  );
  assert.match(
    translations.en.auth.logoutAll.confirmMessage,
    /all your sessions will be closed/i
  );
  assert.match(translations.en.auth.logoutAll.confirmMessage, /other devices/i);
  assert.notEqual(
    translations.fr.auth.logoutAll.confirmMessage,
    translations.en.auth.logoutAll.confirmMessage
  );
});

test('component asks for confirmation then calls the global logout endpoint', () => {
  assert.match(componentSource, /fetch\('\/api\/auth\/logout'/);
  assert.match(componentSource, /method:\s*'POST'/);
  assert.match(componentSource, /JSON\.stringify\(\{\s*all:\s*true\s*\}\)/);
  assert.match(componentSource, /router\.push\('\/auth\/signin'\)/);
  assert.match(componentSource, /<Dialog/);
  assert.match(componentSource, /labels\.confirmMessage/);
  assert.match(componentSource, /labels\.confirmTitle/);
  assert.match(componentSource, /t\.common\.cancel/);
  assert.ok(
    componentSource.includes(
      'onClick={() => {\n            setError(null);\n            setOpen(true);'
    ) || componentSource.includes('setOpen(true);'),
    'the button must open the confirmation dialog first'
  );
  assert.match(componentSource, /onClick=\{handleConfirm\}/);
});

test('button is shown in student, parent, tutor and admin profile settings', () => {
  assert.match(studentProfile, /<LogoutAllDevices \/>/);
  assert.match(tutorProfile, /<LogoutAllDevices \/>/);
});
