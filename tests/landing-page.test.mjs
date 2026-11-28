// Unit tests for the landing page (index.html).
//
// The page is a single static HTML document with inline vanilla JS, so the
// tests load it into jsdom, let the inline scripts run, and assert on the DOM
// the visitor actually gets.
//
// Run: npm install && npm test
// When the source is mounted read-only, run the tests from a writable copy of
// this folder next to an installed jsdom and point SITE_DIR at the page:
//   SITE_DIR=/site node --test tests/*.test.mjs
// (SITE_DIR defaults to the repository root.)

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const siteDir =
  process.env.SITE_DIR ||
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadPage({ beforeParse } = {}) {
  const html = readFileSync(path.join(siteDir, 'index.html'), 'utf8');
  return new JSDOM(html, {
    url: 'https://example.com/5-minute-reset/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse,
  });
}

function waitFor(predicate, timeout = 3000, step = 50) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    (function poll() {
      let result = false;
      try {
        result = predicate();
      } catch (err) {
        reject(err);
        return;
      }
      if (result) return resolve(true);
      if (Date.now() - started > timeout) {
        reject(new Error('Timed out waiting for condition'));
        return;
      }
      setTimeout(poll, step);
    })();
  });
}

test('registration form is rendered and ready for input', () => {
  const { window } = loadPage();
  try {
    const doc = window.document;

    const form = doc.getElementById('form');
    assert.ok(form, 'registration form exists');

    for (const id of ['name', 'email', 'goal', 'submit']) {
      assert.ok(doc.getElementById(id), `#${id} is present`);
    }

    assert.equal(doc.getElementById('email').getAttribute('type'), 'email');
    assert.equal(doc.getElementById('submit').textContent.trim(), 'BEGIN MY RESTORATION');
    assert.equal(doc.getElementById('form').closest('[hidden]'), null, 'form is not hidden');

    // The visitor starts on the form, never on the thank-you panel.
    assert.equal(doc.getElementById('panel').classList.contains('done'), false);
    assert.equal(doc.getElementById('thanks').getAttribute('aria-live'), 'polite');
    assert.equal(doc.getElementById('who').textContent, '');
  } finally {
    window.close();
  }
});

test('a previous registration is not restored from storage', () => {
  const { window } = loadPage({
    beforeParse(win) {
      win.localStorage.setItem(
        'kameldi_registered',
        JSON.stringify({ name: 'Диана', email: 'old@example.com', goal: 'test' })
      );
    },
  });
  try {
    const doc = window.document;
    assert.equal(doc.getElementById('panel').classList.contains('done'), false);
    assert.equal(doc.getElementById('who').textContent, '');
    assert.equal(doc.getElementById('name').value, '');
  } finally {
    window.close();
  }
});

test('registration form validates empty fields without sending', () => {
  const { window } = loadPage();
  try {
    const doc = window.document;
    doc.getElementById('submit').click();

    assert.equal(doc.getElementById('e-name').textContent, 'Please enter your name.');
    assert.equal(doc.getElementById('e-email').textContent, 'Please enter a valid email.');
    assert.equal(doc.getElementById('name').getAttribute('aria-invalid'), 'true');
    assert.equal(doc.getElementById('email').getAttribute('aria-invalid'), 'true');
    // Still on the form, nothing submitted.
    assert.equal(doc.getElementById('panel').classList.contains('done'), false);
  } finally {
    window.close();
  }
});

test('5-minute timer is rendered with its freeze types and controls', () => {
  const { window } = loadPage();
  try {
    const doc = window.document;

    assert.equal(doc.getElementById('resetClock').textContent, '05:00');
    assert.equal(doc.getElementById('resetCap').textContent, 'Ready — 300 seconds total');
    assert.ok(doc.getElementById('resetFill'), 'progress bar is present');

    for (const [id, label] of [
      ['resetStart', 'START'],
      ['resetPause', 'PAUSE'],
      ['resetRestart', 'RESET'],
    ]) {
      assert.equal(doc.getElementById(id).textContent.trim(), label);
      assert.equal(doc.getElementById(id).getAttribute('type'), 'button');
    }

    const tabs = [...doc.querySelectorAll('.modes button')];
    assert.deepEqual(
      tabs.map((tab) => tab.getAttribute('data-mode')),
      ['overwhelm', 'perfectionism', 'dopamine']
    );
    assert.ok(doc.getElementById('resetTip').textContent.trim().length > 0, 'freeze tip is shown');
  } finally {
    window.close();
  }
});

test('START runs the clock and RESET returns it to five minutes', async () => {
  const { window } = loadPage();
  try {
    const doc = window.document;
    const clock = doc.getElementById('resetClock');
    const cap = doc.getElementById('resetCap');

    doc.getElementById('resetStart').click();
    await waitFor(() => clock.textContent !== '05:00');
    assert.match(clock.textContent, /^04:5\d$/);
    assert.equal(cap.textContent, 'Running — follow the clock, not the pressure.');
    assert.match(doc.getElementById('resetFill').style.width, /^9\d(\.\d+)?%$/);

    doc.getElementById('resetRestart').click();
    assert.equal(clock.textContent, '05:00');
    assert.equal(cap.textContent, 'Ready — 300 seconds total');
    assert.equal(doc.getElementById('resetFill').style.width, '100%');
  } finally {
    window.close();
  }
});
