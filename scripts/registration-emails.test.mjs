import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './test-module.mjs';

function setup(provider, overrides = {}) {
  const deliveries = [];
  const env = {
    NODE_ENV: 'production',
    MAIL_PROVIDER: provider,
    SMTP_HOST: 'mail.example.test',
    RESEND_API_KEY: 'test-key',
    NEXT_PUBLIC_APP_URL: 'https://sikaschool.com',
    ...overrides,
  };
  const capture = async payload => {
    deliveries.push(payload);
    return { error: null };
  };
  const emails = loadModule(
    'lib/registration-emails.ts',
    {
      nodemailer: {
        __esModule: true,
        default: { createTransport: () => ({ sendMail: capture }) },
      },
      resend: {
        Resend: class {
          emails = { send: capture };
        },
      },
      '@/lib/constants': {
        APP_CONFIG: {
          NAME: 'SikaSchool',
          SUPPORT_EMAIL: 'support@example.test',
        },
      },
    },
    { process: { env } }
  );
  return { emails, deliveries };
}

const cases = [
  {
    label: 'default sender uses the current production domain',
    env: {},
    from: 'SikaSchool <noreply@sikaschool.com>',
  },
  {
    label: 'blank settings retain the default sender',
    env: { MAIL_FROM_EMAIL: '  ', RESEND_FROM_EMAIL: '  ' },
    from: 'SikaSchool <noreply@sikaschool.com>',
  },
  {
    label: 'MAIL_FROM_EMAIL takes priority over RESEND_FROM_EMAIL',
    env: {
      MAIL_FROM_EMAIL: '  Custom <team@example.test>  ',
      RESEND_FROM_EMAIL: 'Other <other@example.test>',
    },
    from: 'Custom <team@example.test>',
  },
  {
    label: 'RESEND_FROM_EMAIL remains a supported override',
    env: { RESEND_FROM_EMAIL: '  Custom <team@example.test>  ' },
    from: 'Custom <team@example.test>',
  },
  {
    label: 'blank MAIL_FROM_EMAIL falls back to RESEND_FROM_EMAIL',
    env: {
      MAIL_FROM_EMAIL: '  ',
      RESEND_FROM_EMAIL: 'Custom <team@example.test>',
    },
    from: 'Custom <team@example.test>',
  },
];

for (const provider of ['smtp', 'resend']) {
  for (const { label, env, from } of cases) {
    test(provider + ': ' + label, async () => {
      const { emails, deliveries } = setup(provider, env);
      await emails.sendPasswordResetEmail({
        to: 'student@example.test',
        firstName: 'Élise',
        resetToken: 'test-token',
      });
      assert.equal(deliveries.length, 1);
      const delivery = deliveries[0];
      assert.equal(delivery.from, from);
      assert.equal(delivery.to, 'student@example.test');
      assert.match(delivery.subject, /SikaSchool/);
      assert.ok(
        delivery.html.includes(
          'https://sikaschool.com/auth/reset-password?token=test-token'
        )
      );
    });
  }
}

test('existing-account lead sends a distinct admin email for a non-student role', async () => {
  const { emails, deliveries } = setup('resend');
  await emails.sendRegistrationResendEmails(
    {},
    {
      newUser: {
        id: 'existing-id',
        email: 'existing@example.test',
        first_name: 'Usurpateur',
        last_name: 'Test',
        role: 'ADMIN',
      },
      intakeDetails: { phone: '0600000000', accountType: 'student' },
      existingAccount: true,
    }
  );
  assert.equal(deliveries.length, 1);
  assert.match(deliveries[0].subject, /Nouvelle demande — compte existant/);
  assert.ok(
    deliveries[0].html.includes('Aucune donnée du compte n’a été modifiée.')
  );
  assert.ok(deliveries[0].html.includes('Ouvrir l’administration'));
  assert.ok(deliveries[0].html.includes('/tutor/administration'));
  assert.ok(deliveries[0].html.includes('0600000000'));
});
