import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadModule } from './test-module.mjs';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const catalog = loadModule('lib/payments-catalog.ts');

function component(path, mocks = {}) {
  const output = ts.transpileModule(
    readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
      },
    }
  ).outputText;
  const exports = {};
  vm.runInNewContext(output, {
    exports,
    require: name => (name in mocks ? mocks[name] : require(name)),
  });
  return exports;
}

const PlanCard = component('components/Pricing/PlanCard.tsx', {
  '@/components/Common/Card': component('components/Common/Card.tsx'),
  '@/lib/payments-catalog': catalog,
}).default;

function rendered(plan, language) {
  return renderToStaticMarkup(
    createElement(PlanCard, { plan, language }, 'Checkout')
  )
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ');
}

for (const language of ['fr', 'en']) {
  test(`${language}: subscriptions show the monthly price and session allowance`, () => {
    for (const plan of catalog.CLIENT_PLANS.filter(
      plan => plan.kind === 'SUBSCRIPTION'
    )) {
      const text = rendered(plan, language);
      const month = language === 'fr' ? 'mois' : 'month';
      assert.ok(
        text.includes(
          language === 'fr' ? 'Abonnement mensuel' : 'Monthly subscription'
        )
      );
      assert.ok(
        text.includes(
          `${catalog.formatEuros(plan.priceCents).replace(/\s+/g, ' ')} / ${month}`
        ),
        text
      );
      assert.ok(
        text.includes(
          `${plan.sessions} ${language === 'fr' ? 'séances' : 'sessions'} / ${month}`
        ),
        text
      );
      assert.ok(
        !text.includes(language === 'fr' ? 'À la séance' : 'Single session')
      );
    }
  });

  test(`${language}: packs and single sessions never acquire a recurring price label`, () => {
    for (const plan of catalog.CLIENT_PLANS.filter(
      plan => plan.kind !== 'SUBSCRIPTION'
    )) {
      const text = rendered(plan, language);
      assert.ok(!text.includes(language === 'fr' ? '/ mois' : '/ month'));
      assert.ok(
        text.includes(
          plan.kind === 'PACK'
            ? `Pack ${plan.badge}`
            : language === 'fr'
              ? 'À la séance'
              : 'Single session'
        )
      );
    }
  });
}
