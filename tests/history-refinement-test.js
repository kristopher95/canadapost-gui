'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');

(async () => {
  const evidenceRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cpcr-history-evidence-'));
  const evidencePath = path.join(evidenceRoot, 'unchanged-evidence.txt');
  const evidence = Buffer.from('synthetic evidence sentinel');
  fs.writeFileSync(evidencePath, evidence);
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, bypassCSP: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.addInitScript(value => { window.__evidencePath = value; }, evidencePath);
  await page.addInitScript(() => {
    window.__historyRecords = Array.from({ length: 500 }, (_, index) => ({
      id: 500 - index,
      trackingNumber: index === 498 ? `LONG${'9'.repeat(180)}` : `HISTORY${String(index).padStart(12, '0')}`,
      referenceNumber: index === 497 ? `REFERENCE-${'unbroken'.repeat(100)}` : `REFERENCE-${index}`,
      attemptedAt: '2026-07-29T12:00:00.000Z',
      status: index === 0 ? 'unknown' : (index % 3 === 0 ? 'failed' : 'submitted'),
      needsAttention: index === 0,
      confirmationNumber: `CONF-${index}`,
      message: index === 499 ? `Long error ${'message-with-detail/'.repeat(200)}` : (index === 496 ? '' : `Outcome ${index}`),
      screenshotPath: index === 0 ? window.__evidencePath : '',
      textPath: ''
    }));
    window.__historyCalls = [];
    window.__mutationCalls = [];
    window.prompt = () => '';
    window.confirm = () => true;
    window.alert = message => { window.__lastAlert = String(message || ''); };
    const ok = async () => ({ ok: true });
    window.cpApp = new Proxy({
      onEvent: () => {}, onRun: () => {}, onStage: () => {}, onBrowserActivity: () => {},
      loadLocale: async () => ({ ok: true, messages: {}, locale: 'en-CA' }),
      loadConfig: async () => ({ ok: true, appVersion: '0.4.2', setupCompleted: true, databaseIntegrity: { ok: true }, dashboard: {}, reconciliationCount: 0 }),
      listHistory: async options => {
        window.__historyCalls.push({ ...options });
        const isSubmitted = record => ['submitted', 'submitted_manual'].includes(record.status);
        const query = String(options.search || '').toLowerCase();
        const matches = window.__historyRecords.filter(record => {
          if (query && ![record.trackingNumber, record.referenceNumber, record.confirmationNumber]
            .some(value => String(value || '').toLowerCase().includes(query))) return false;
          if (options.status === 'submitted') return isSubmitted(record);
          if (options.status === 'needs_attention') return record.needsAttention;
          return !options.status || options.status === 'all' || record.status === options.status;
        });
        matches.sort((a, b) => options.sort === 'oldest' ? a.id - b.id
          : options.sort === 'tracking' ? a.trackingNumber.localeCompare(b.trackingNumber) || b.id - a.id
            : b.id - a.id);
        const offset = Number(options.offset || 0);
        return {
          ok: true,
          items: matches.slice(offset, offset + Number(options.limit || 250)),
          summary: {
            submitted: matches.filter(isSubmitted).length,
            reconciliation: matches.filter(record => record.needsAttention).length,
            historyRecords: matches.length
          }
        };
      },
      getDashboard: async () => ({ ok: true, dashboard: {
        submitted: 999,
        reconciliation: 999,
        historyRecords: 999
      }, integrity: { ok: true } }),
      reconcileAttempt: async value => {
        window.__mutationCalls.push(['reconcileAttempt', value]);
        const item = window.__historyRecords.find(record => Number(record.id) === Number(value.attemptId));
        if (item && ['unknown', 'in_progress'].includes(item.status) &&
            (value.verified !== true || value.noSubmissionConfirmed !== true || String(value.note || '').trim().length < 10)) {
          return { ok: false, error: 'Verification required' };
        }
        if (item && value.action === 'retry') { item.status = 'retry_approved'; item.needsAttention = true; }
        return { ok: true };
      },
      previewClaims: async () => ({ ok: true, items: [{
        recordId: 9001, evidenceHash: 'a'.repeat(64), trackingNumber: 'HISTORY000000000000',
        referenceNumber: 'REFERENCE-0', serviceCode: 'EXP', executionState: 'executable', executable: true
      }] })
    }, { get: (target, property) => property in target ? target[property] : ok });
  });

  try {
    await page.goto(`file://${path.resolve(__dirname, '../index.html')}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof window.refreshHistory === 'function');
    await page.evaluate(() => window.activateTab('historyTab'));
    const rows = page.locator('#historyList .history-row:not(.head)');
    const waitForRows = count => page.waitForFunction(expected =>
      document.querySelectorAll('#historyList .history-row:not(.head)').length === expected, count);
    await waitForRows(100);
    assert.strictEqual(await page.locator('#historyRecordTotal').textContent(), '500',
      'History summary must describe all matching records, not just the first page');
    assert.strictEqual(await page.locator('#historySubmitted').textContent(), '333');
    assert.strictEqual(await page.locator('#historyNeedsAttention').textContent(), '1');
    assert.deepStrictEqual(await page.evaluate(() => window.__historyCalls.at(-1)), {
      limit: 100, offset: 0, latestOnly: true, search: '', status: 'all', sort: 'newest'
    });
    for (const count of [200, 300, 400, 500]) {
      await page.locator('#historyMore').click();
      await waitForRows(count);
      assert.strictEqual(await page.evaluate(() => window.__historyCalls.at(-1).offset), count - 100);
    }
    assert.strictEqual(new Set(await rows.locator(':scope > :first-child').allTextContents()).size, 500,
      'Pagination must not duplicate records');
    if (await page.locator('#historyMore').isVisible()) {
      // A full final page may require one empty request to discover the end.
      await page.locator('#historyMore').click();
      await page.waitForFunction(() => document.getElementById('historyMore').hidden);
      await waitForRows(500);
    }

    assert.strictEqual(await page.locator('#reconciliationBadge').count(), 0);
    assert.strictEqual(await page.locator('#tabHistory .notification-badge').count(), 0);
    assert.strictEqual(await page.locator('#notificationsBadge').count(), 1, 'Results notification indicator must remain');
    const pseudo = await page.locator('#tabHistory').evaluate(element => ({ before: getComputedStyle(element, '::before').content, after: getComputedStyle(element, '::after').content }));
    assert(['none', 'normal', '""'].includes(pseudo.before));
    assert(['none', 'normal', '""'].includes(pseudo.after));

    for (const viewport of [{ width: 980, height: 680 }, { width: 1280, height: 720 }, { width: 1600, height: 1000 }, { width: 2560, height: 1440 }]) {
      await page.setViewportSize(viewport);
      // Wait for Chromium's resize and layout to settle, particularly on macOS.
      await page.waitForFunction(size =>
        window.innerWidth === size.width && window.innerHeight === size.height, viewport);
      await page.evaluate(() => new Promise(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const layout = await page.evaluate(() => {
        const list = document.getElementById('historyList');
        const head = list.querySelector('.history-row.head');
        list.scrollTop = 500;
        const style = getComputedStyle(list);
        const headStyle = getComputedStyle(head);
        return {
          height: list.clientHeight,
          maxHeight: Math.min(window.innerHeight * 0.6, 640),
          verticalScroll: list.scrollHeight > list.clientHeight,
          overflowX: style.overflowX,
          overflowY: style.overflowY,
          sticky: headStyle.position,
          stickyTop: headStyle.top,
          stickyOffset: Math.abs(head.getBoundingClientRect().top - list.getBoundingClientRect().top),
          headerBackground: headStyle.backgroundColor,
          documentWidth: document.documentElement.scrollWidth,
          viewportWidth: document.documentElement.clientWidth,
          tabHeight: document.getElementById('tabHistory').getBoundingClientRect().height,
          adjacentTabHeight: document.getElementById('tabResults').getBoundingClientRect().height
        };
      });
      assert(layout.height >= 258, `${viewport.width}x${viewport.height} History list lost its useful minimum height`);
      assert(layout.height <= layout.maxHeight + 2, `${viewport.width}x${viewport.height} History list exceeded its responsive maximum: ${JSON.stringify(layout)}`);
      assert.strictEqual(layout.verticalScroll, true);
      assert.strictEqual(layout.overflowX, 'auto');
      assert.strictEqual(layout.overflowY, 'auto');
      assert.strictEqual(layout.sticky, 'sticky');
      assert.strictEqual(layout.stickyTop, '0px');
      assert(layout.stickyOffset <= 2, 'History header did not remain pinned to its scrolling container');
      assert(!['transparent', 'rgba(0, 0, 0, 0)'].includes(layout.headerBackground));
      assert(layout.documentWidth <= layout.viewportWidth + 1, `${viewport.width}x${viewport.height} developed application-level horizontal overflow`);
      assert(Math.abs(layout.tabHeight - layout.adjacentTabHeight) <= 1, 'Removing the History badge changed tab alignment');
    }

    assert.strictEqual(await page.locator('#historySearch').count(), 1);
    assert.strictEqual(await page.locator('#historySort').count(), 1);
    assert.strictEqual(await page.locator('#historyStatusFilter').count(), 1);
    assert.strictEqual(await page.locator('#clearHistoryFilters').count(), 0);
    assert.strictEqual(await page.locator('#reconciliationList').count(), 0);
    assert.strictEqual(await page.locator('#manualShipmentList').count(), 0);
    assert.strictEqual(await page.locator('#historyClassificationList').count(), 0);
    assert.strictEqual(await page.locator('#refreshBrowserSession').count(), 0);
    assert.strictEqual(await page.locator('#clearBrowserSession').count(), 0);
    assert.strictEqual(await page.locator('#historyList').getByText('Needs attention', { exact: true }).count(), 1);
    const attentionRow = page.locator('#historyList .history-row:not(.head)').first();
    assert.strictEqual(await attentionRow.getByRole('button', { name: 'View evidence' }).count(), 1,
      'attention records must retain evidence access');
    assert.strictEqual(await attentionRow.getByRole('button', { name: 'Mark submitted' }).count(), 0);
    assert.strictEqual(await attentionRow.getByRole('button', { name: 'Mark not submitted' }).count(), 0);
    assert.strictEqual(await attentionRow.getByRole('button', { name: 'Approve retry' }).count(), 0);
    assert.strictEqual(await attentionRow.getByRole('button', { name: 'Retry in Step 2' }).count(), 1);
    const ordinaryRow = page.locator('#historyList .history-row:not(.head)').nth(1);
    assert.strictEqual(await ordinaryRow.locator('.history-actions button').count(), 0,
      'submitted History rows must not expose retry actions');
    const failedRow = page.locator('#historyList .history-row:not(.head)').nth(3);
    assert.strictEqual(await failedRow.getByRole('button', { name: 'Retry in Step 2' }).count(), 1,
      'failed History rows must expose the simple Step 2 retry action');
    assert.strictEqual(await page.evaluate(() => window.__historyRecords.length), 500,
      'History rendering must not delete historical reconciliation records');
    assert.deepStrictEqual(await page.evaluate(() => window.__mutationCalls), [],
      'History rendering must not invoke reconciliation mutation IPC');
    assert.deepStrictEqual(fs.readFileSync(evidencePath), evidence, 'History rendering changed an evidence file');
    assert.strictEqual(await attentionRow.locator('.history-actions button').count(), 3,
      'uncertain claims must offer evidence, verified resolution and retry');
    await page.locator('#historyStatusFilter').selectOption('submitted');
    await waitForRows(100);
    assert.strictEqual(await page.locator('#historyRecordTotal').textContent(), '333');
    for (const count of [200, 300, 333]) {
      await page.locator('#historyMore').click();
      await waitForRows(count);
    }
    assert.strictEqual(await page.locator('#historyMore').isVisible(), false);
    await page.locator('#historyStatusFilter').selectOption('needs_attention');
    await waitForRows(1);
    assert.strictEqual(await page.locator('#historyNeedsAttention').textContent(), '1');
    await page.locator('#historyStatusFilter').selectOption('failed');
    await waitForRows(100);
    await page.locator('#historyMore').click();
    await waitForRows(166);
    await page.locator('#historyStatusFilter').selectOption('all');
    await waitForRows(100);

    // Search is server-side and must find records beyond the first page.
    for (const query of ['CONF-495', 'REFERENCE-495', 'HISTORY000000000495']) {
      await page.locator('#historySearch').fill(query);
      await page.waitForFunction(expected =>
        window.__historyCalls.at(-1)?.search === expected &&
        document.querySelectorAll('#historyList .history-row:not(.head)').length === 1, query);
      assert.strictEqual(await rows.first().getByText('CONF-495', { exact: true }).count(), 1);
      assert.strictEqual(await page.evaluate(() => window.__historyCalls.at(-1).offset), 0);
    }
    await page.locator('#historySearch').fill('');
    await waitForRows(100);
    await page.locator('#historySort').selectOption('oldest');
    await page.waitForFunction(() =>
      document.querySelector('#historyList .history-row:not(.head)')?.textContent.includes('CONF-499'));
    await page.locator('#historySort').selectOption('newest');
    await page.waitForFunction(() =>
      document.querySelector('#historyList .history-row:not(.head)')?.textContent.includes('CONF-0'));
    assert.strictEqual(await page.locator('#historySubmitted').textContent(), '333');
    assert.strictEqual(await page.locator('#historyNeedsAttention').textContent(), '1');
    assert.strictEqual(await page.locator('#historyRecordTotal').textContent(), '500');

    // An uncertain submission cannot be retried without explicit verification.
    await attentionRow.getByRole('button', { name: 'Retry in Step 2' }).click();
    const dialog = page.locator('dialog.history-resolution');
    await dialog.waitFor({ state: 'visible' });
    await dialog.locator('button[type="button"]').click();
    await dialog.waitFor({ state: 'detached' });
    assert.deepStrictEqual(await page.evaluate(() => window.__mutationCalls), []);
    await attentionRow.getByRole('button', { name: 'Retry in Step 2' }).click();
    await dialog.waitFor({ state: 'visible' });
    await dialog.locator('input[name="note"]').fill('Synthetic verified no submission exists.');
    await dialog.locator('button[type="submit"]').click();
    assert.strictEqual(await dialog.isVisible(), true, 'unchecked verification must prevent retry');
    assert.deepStrictEqual(await page.evaluate(() => window.__mutationCalls), []);
    await dialog.locator('input[name="verified"]').check();
    await dialog.locator('button[type="submit"]').click();
    await page.waitForFunction(() => window.__mutationCalls.length === 1);
    assert.deepStrictEqual(await page.evaluate(() => window.__mutationCalls[0][1]), {
      attemptId: 500,
      action: 'retry',
      note: 'Synthetic verified no submission exists.',
      verified: true,
      noSubmissionConfirmed: true
    });
    await page.waitForFunction(() => document.getElementById('tabStep3').getAttribute('aria-selected') === 'true');
    assert.strictEqual(await page.locator('#claimQueueList input[type="checkbox"]:checked').count(), 1, 'retry target should be selected in Step 2');
    assert.strictEqual(await page.locator('#historyNeedsAttention').textContent(), '1',
      'retry approval alone does not constitute a successful submission');

    await page.evaluate(async () => {
      const record = window.__historyRecords.find(item => item.id === 500);
      record.status = 'submitted';
      record.needsAttention = false;
      record.confirmationNumber = 'RETRY-SUCCESS';
      record.message = 'Submitted on retry';
      await window.refreshHistory();
    });
    assert.strictEqual(await page.locator('#historyList').getByText('RETRY-SUCCESS', { exact: true }).count(), 1);
    assert.strictEqual(await page.locator('#historyList .history-row.history-status-submitted').filter({ hasText: 'RETRY-SUCCESS' }).count(), 1);
    assert.strictEqual(await page.locator('#historySubmitted').textContent(), '334', 'History submitted count should update after a successful retry');
    assert.strictEqual(await page.locator('#historyNeedsAttention').textContent(), '0');

    await page.evaluate(async () => {
      window.__historyRecords.unshift({ id: 501, trackingNumber: 'NEW-HISTORY-RECORD', attemptedAt: '2026-07-29T15:00:00Z', status: 'submitted', confirmationNumber: 'NEW', message: 'New record' });
      await window.refreshHistory();
    });
    assert.strictEqual(await page.locator('#historyList').getByText('NEW-HISTORY-RECORD', { exact: true }).count(), 1, 'History did not display a newly refreshed record');

    for (const count of [0, 1, 19, 50]) {
      await page.evaluate(recordCount => window.renderHistory(window.__historyRecords.slice(0, recordCount)), count);
      assert.strictEqual(await page.locator('#historyList .history-row:not(.head)').count(), count);
    }

    process.stdout.write('Paginated Claim History search, filtering, verified retry, dynamic status and 500-record layout tests passed.\n');
  } finally {
    await browser.close();
    fs.rmSync(evidenceRoot, { recursive: true, force: true });
  }
})().catch(error => {
  process.stderr.write(`${error.stack || error.message}\n`);
  process.exitCode = 1;
});
