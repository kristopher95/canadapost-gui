'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const espree = require('espree');
const { createSharedContext } = require('../renderer/shared-context');
const english = require('../locales/en-CA.json');
const read = (file) =>
  fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const html = read('index.html');
const renderer = read('renderer.js');
const css = read('renderer/components.css');
const ast = espree.parse(renderer, { ecmaVersion: 'latest', range: true });
const source = (entry) => renderer.slice(...entry.range);
const functionSource = (name) =>
  source(
    ast.body.find(
      (entry) => entry.type === 'FunctionDeclaration' && entry.id.name === name,
    ),
  );
const handlerSource = (prefix) =>
  source(ast.body.find((entry) => source(entry).startsWith(prefix)));

class Element {
  constructor(tag = 'div', attrs = {}) {
    this.tagName = tag;
    this.attrs = attrs;
    this.id = attrs.id;
    this.children = [];
    this.listeners = {};
    this.value = attrs.value || '';
    this.checked = 'checked' in attrs;
    this.disabled = 'disabled' in attrs;
    this.hidden = 'hidden' in attrs;
    this.open = false;
    this.dataset = {};
    this.className = attrs.class || '';
    this.text = '';
  }
  appendChild(child) {
    this.children.push(child);
    child.parent = this;
    return child;
  }
  append(...children) {
    children.forEach((child) => this.appendChild(child));
  }
  replaceChildren(...children) {
    this.text = '';
    this.children = [];
    this.append(...children);
  }
  set textContent(text) {
    this.text = String(text);
    this.children = [];
  }
  get textContent() {
    return (
      this.text + this.children.map((child) => child.textContent).join(' ')
    );
  }
  addEventListener(type, listener) {
    this.listeners[type] = listener;
  }
  async fire(type, payload = {}) {
    await this.listeners[type]?.({
      preventDefault() {},
      target: this,
      ...payload,
    });
    // Toggle listeners intentionally launch an async load without blocking the DOM event.
    for (let turn = 0; turn < 12; turn++) await Promise.resolve();
  }
}
function documentFixture() {
  const root = new Element();
  const stack = [root];
  const elements = {};
  const voids = new Set(['input', 'meta', 'link', 'br', 'hr', 'img']);
  for (const match of html.matchAll(
    /<!--[\s\S]*?-->|<![^>]*>|<\/?([\w-]+)([^>]*)>/g,
  )) {
    if (!match[1]) continue;
    const tag = match[1];
    if (match[0].startsWith('</')) {
      assert.equal(stack.at(-1).tagName, tag, `Invalid nesting at ${match[0]}`);
      stack.pop();
      continue;
    }
    const attrs = {};
    for (const attr of match[2].matchAll(/([\w-]+)(?:="([^"]*)")?/g))
      attrs[attr[1]] = attr[2] ?? '';
    const element = stack.at(-1).appendChild(new Element(tag, attrs));
    if (element.id) {
      assert(!elements[element.id], `Duplicate ID: ${element.id}`);
      elements[element.id] = element;
    }
    if (!voids.has(tag)) stack.push(element);
  }
  assert.equal(stack.length, 1, 'All elements must be closed');
  for (const element of Object.values(elements))
    if (element.tagName === 'select')
      element.value = element.children[0].attrs.value;
  return {
    elements,
    getElementById: (id) => elements[id],
    createElement: (tag) => new Element(tag),
    documentElement: { lang: 'en-CA' },
  };
}
function assertLayoutContracts() {
  const { elements: el } = documentFixture();
  assert.equal(el.profileVerified.parent.tagName, 'label');
  assert.equal(el.profileVerified.parent.parent.attrs.class, 'check-row');
  assert.equal(
    el.profileVerified.parent.parent.parent.id,
    'profileVerification',
  );
  assert(el.profileVerification.hidden);
  const grid = el.schedulePanel.parent;
  assert.equal(grid.attrs.class, 'settings-grid');
  const contact = el.claimContactEmail.parent.parent;
  assert.equal(
    grid.children.indexOf(el.schedulePanel),
    grid.children.indexOf(contact) + 1,
  );
  assert.equal(
    grid.children.indexOf(el.saveUserSettings.parent),
    grid.children.indexOf(el.schedulePanel) + 1,
  );
  assert(
    el.saveUserSettings.parent.children.some(
      (child) => child.tagName === 'footer',
    ),
  );
  assert.notEqual(
    el.auditCadence.parent.parent,
    el.backupCadence.parent.parent,
  );
  assert(el.backupScheduleOptions.hidden);
  for (const id of [
    'historySearch',
    'historySort',
    'historyStatusFilter',
    'financeFrom',
    'financeThrough',
  ]) {
    const field = el[id].parent;
    assert.match(field.attrs.class, /field/);
    assert.equal(field.children[0].tagName, 'label');
    assert.equal(field.children[0].attrs.for, id);
  }
  assert.equal(el.financeFrom.parent.parent, el.financeThrough.parent.parent);
  for (const id of ['schedulePanel', 'financePanel', 'financeOutcomePanel'])
    assert.match(el[id].attrs.class, /feature-panel/);
  for (const id of [
    'financeRefresh',
    'financeExportcsv',
    'financeExporthtml',
    'financeSave',
  ])
    assert.equal(el[id].attrs.class, 'secondary');
  assert(el.stop.disabled && el.forceStopStep3.disabled);
  assert.match(
    css,
    /#settingsTab\.settings-panel\.active\s*\{[^}]*display: flex !important;[^}]*overflow-y: auto !important/s,
  );
  assert.match(css, /#settingsTab > \*\s*\{\s*flex: 0 0 auto/);
  assert.match(
    css,
    /\.feature-panel\s*\{[^}]*position: static;[^}]*height: auto;[^}]*overflow: visible/s,
  );
  assert.match(css, /\.feature-panel:not\(\[open\]\) > :not\(summary\)/);
  assert.match(
    css,
    /\.step-tab \.notification-badge\[hidden\][^}]*display: none !important/s,
  );
  assert.match(
    css,
    /input\[type="checkbox"\]\s*\{[^}]*width: 16px;[^}]*height: 16px;[^}]*min-height: 16px;/s,
  );
  assert(
    !read('renderer/base.css').includes('.field input,'),
    'Full-width field inputs must exclude checkboxes',
  );
  assert(
    !read('renderer/base.css').includes('input, select, textarea {'),
    'Generic input sizing must exclude checkboxes',
  );
  assert(!html.includes('data-i18n="finance.issuedMinor"'));
  assert(!html.includes('data-i18n="finance.receivedMinor"'));
}
function rendererFixture(file, api) {
  const document = documentFixture();
  const context = createSharedContext();
  class FixedDate extends Date {
    constructor(...args) {
      super(...(args.length ? args : [2026, 10, 15, 12]));
    }
  }
  const window = {
    RendererContext: context,
    cpApp: api,
    tr: (key) => english[key] || key,
  };
  vm.runInNewContext(
    read(file),
    {
      window,
      document,
      Date: FixedDate,
      Intl,
      FormData: class {
        constructor() {
          return [][Symbol.iterator]();
        }
      },
    },
    { filename: file },
  );
  return { document, context, el: document.elements };
}
async function testFinance() {
  const empty = {
    account: '0001234567',
    totals: [],
    monthly: [],
    approvalRate: null,
    counts: {
      pending: 2,
      approved: 0,
      rejected: 0,
      closed: 0,
      payment_issued: 0,
      payment_received: 0,
      unknown: 0,
    },
  };
  let response = { ok: true, report: empty, canExport: true };
  let calls = 0;
  let lastRange;
  const { el, context } = rendererFixture('renderer/finances.js', {
    financialSummary: async (range) => {
      lastRange = range;
      return response;
    },
    exportFinancialReport: async () => {
      calls++;
      return { canceled: true };
    },
  });
  assert.equal(el.financeFrom.value, '2026-11-01');
  assert.equal(el.financeThrough.value, '2026-11-30');
  assert(el.financeSave.disabled && el.financeExportcsv.disabled);
  el.financePanel.open = true;
  await el.financePanel.fire('toggle');
  assert.equal(lastRange.from, '2026-11-01');
  assert.equal(lastRange.through, '2026-11-30');
  const cards = () =>
    el.financialSummary.children.find(
      (child) => child.className === 'financial-cards',
    ).children;
  assert.equal(cards().length, 4);
  assert.match(cards()[0].textContent, /Unavailable/);
  assert.match(cards()[1].textContent, /Unavailable/);
  assert.match(cards()[2].textContent, /^2 /);
  assert.match(cards()[3].textContent, /Unavailable/);
  assert(!el.financeSave.disabled);
  response = {
    ok: true,
    canExport: true,
    report: {
      ...empty,
      approvalRate: 0.5,
      totals: [
        {
          currency: 'CAD',
          issuedMinor: 1234,
          receivedMinor: 1234,
          unknownAmounts: 1,
        },
      ],
      monthly: [
        {
          month: '2026-11',
          currency: 'CAD',
          issuedMinor: 1234,
          receivedMinor: 1234,
        },
      ],
    },
  };
  await el.financeRefresh.fire('click');
  assert.match(cards()[0].textContent, /12\.34/);
  assert.match(cards()[1].textContent, /12\.34/);
  assert(
    !el.financialSummary.textContent.includes('24.68'),
    'Issued and received must not be added',
  );
  assert.match(cards()[3].textContent, /50%/);
  assert.match(
    el.financialSummary.textContent,
    /Some payment amounts are unavailable/,
  );
  context.events.emit('config:loaded', { isolatedTestMode: true });
  assert(el.financeExportcsv.disabled && el.financeExporthtml.disabled);
  await el.financeExportcsv.fire('click');
  assert.equal(calls, 0);
  context.events.emit('config:loaded', { isolatedTestMode: false });
  await el.financeExportcsv.fire('click');
  assert.equal(calls, 1);
  response = { ok: false, error: english['finance.ownershipRequired'] };
  await el.financeRefresh.fire('click');
  assert(
    el.financeSave.disabled &&
      el.financeOutcomeFields.disabled &&
      el.financeExportcsv.disabled,
  );
  assert.equal(el.financialSummary.textContent, '');
  assert.equal(
    el.financeMessage.textContent,
    english['finance.ownershipRequired'],
  );
  assert(!el.financeMessage.textContent.includes('claims browser'));
  response = {
    ok: true,
    canExport: true,
    report: {
      ...empty,
      totals: [{ currency: 'CAD', receivedMinor: 0, issuedMinor: null }],
    },
  };
  await el.financeRefresh.fire('click');
  assert.match(cards()[0].textContent, /0\.00/);
  assert.match(cards()[1].textContent, /Unavailable/);
}
async function testSchedules() {
  let result = {
    ok: true,
    canSchedule: true,
    state: { audit: { cadence: 'off' }, backup: { cadence: 'off' } },
    backupRetention: 9,
  };
  const calls = [];
  const { el, context } = rendererFixture('renderer/schedules.js', {
    getSchedules: async () => result,
    saveSchedule: async (input) => {
      calls.push({ ...input });
      return { canceled: true };
    },
  });
  assert(
    el.backupScheduleOptions.hidden && el.scheduledBackupPassword.disabled,
  );
  el.schedulePanel.open = true;
  await el.schedulePanel.fire('toggle');
  assert.equal(el.backupRetention.value, '9');
  assert(el.auditScheduleStatus.hidden && el.backupScheduleStatus.hidden);
  assert(!el.backupScheduleSave.disabled, 'Off must still be saveable');
  el.backupCadence.value = 'weekly';
  await el.backupCadence.fire('change');
  assert(
    !el.backupScheduleOptions.hidden && !el.scheduledBackupPassword.disabled,
  );
  el.scheduledBackupPassword.value = 'synthetic-password';
  await el.backupScheduleSave.fire('click');
  assert.equal(calls[0].password, 'synthetic-password');
  assert.equal(
    el.scheduledBackupPassword.value,
    '',
    'Cancellation clears the password field',
  );
  el.scheduledBackupPassword.value = 'another-synthetic-password';
  el.backupCadence.value = 'off';
  await el.backupCadence.fire('change');
  assert(
    el.backupScheduleOptions.hidden &&
      el.backupRetention.disabled &&
      el.backupChooseDestination.disabled,
  );
  assert.equal(el.scheduledBackupPassword.value, '');
  await el.backupScheduleSave.fire('click');
  assert(
    !('password' in calls[1]),
    'Turning a schedule off does not send credentials',
  );
  context.events.emit('config:loaded', { isolatedTestMode: true });
  assert(
    el.auditScheduleSave.disabled &&
      el.backupScheduleSave.disabled &&
      el.backupCadence.disabled,
  );
  await el.auditScheduleSave.fire('click');
  assert.equal(calls.length, 2);
  result = { ok: false, error: 'Synthetic load failure' };
  context.events.emit('config:loaded', { isolatedTestMode: false });
  await el.schedulePanel.fire('toggle');
  assert(el.backupScheduleSave.disabled);
  assert.equal(el.scheduleStatus.textContent, 'Synthetic load failure');
}
async function testWorkflowControls() {
  const { elements: el } = documentFixture();
  const calls = [];
  const state = { profileVerificationRequired: true };
  const context = vm.createContext({
    $: (id) => el[id],
    state,
    submissionRunning: false,
    setStatus: (...args) => calls.push(['status', ...args]),
    setActionLocalized: (...args) => calls.push(['action', ...args]),
    validateSettingsForStep: () => ['Customer number'],
    window: {
      cpApp: {
        loadConfig: async () => ({
          profileVerificationRequired: true,
          hasTrackingCheckpoint: true,
        }),
      },
    },
  });
  for (const name of [
    'setSubmissionRunning',
    'updateProfileVerification',
    'showStep1SetupRequired',
    'startTrackingOnly',
  ])
    vm.runInContext(functionSource(name), context);
  vm.runInContext('setSubmissionRunning(false)', context);
  assert(el.stop.disabled && el.forceStopStep3.disabled);
  vm.runInContext('setSubmissionRunning(true)', context);
  assert(!el.stop.disabled && !el.forceStopStep3.disabled);
  vm.runInContext('setSubmissionRunning(false)', context);
  assert(el.stop.disabled && el.forceStopStep3.disabled);
  vm.runInContext('updateProfileVerification(true)', context);
  assert(!el.profileVerification.hidden);
  el.profileVerified.checked = true;
  vm.runInContext('updateProfileVerification(false)', context);
  assert(el.profileVerification.hidden && !el.profileVerified.checked);
  vm.runInContext(handlerSource("$('importEstHistory')"), context);
  await el.importEstHistory.fire('click');
  assert.deepEqual(calls[0], ['status', 'Setup required', 'warn', 'step1']);
  assert(!el.step1OpenSettings.hidden);
  await vm.runInContext('startTrackingOnly()', context);
  assert.equal(calls.filter((call) => call[0] === 'status').length, 2);
  // No runTracking/import IPC stub exists: missing setup must stop before any operation.
  assert.match(
    handlerSource('window.cpApp.onStage('),
    /stage === 'submit'\) setSubmissionRunning\(status === 'running'\)/,
  );
  assert.match(
    handlerSource('window.cpApp.onRun('),
    /setSubmissionRunning\(false\)/,
  );
  assert.match(handlerSource("$('stop')"), /if \(!submissionRunning\) return/);
  assert.match(
    read('main.js'),
    /profileVerificationRequired: !accountProfile\.readIdentity\(DB_PATH\)/,
  );
}
async function testFinancialOwnershipMessages() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cpcr-ui-finance-'));
  try {
    const config = { estCustomerNumber: '1234567', webUsername: 'synthetic' };
    const handlers = {};
    const dbPath = path.join(directory, 'app.sqlite');
    require('../main/product-services').registerProductServices({
      register: (name, fn) => {
        handlers[name] = fn;
      },
      dbPath,
      readConfig: () => config,
      coordinator: { run: (_operation, fn) => fn() },
      isolated: true,
      tr: (key) => english[key] || key,
    });
    const missing = await handlers['finance:get'](null, {});
    assert.equal(missing.code, 'PROFILE_VERIFICATION_REQUIRED');
    assert.equal(missing.error, english['finance.ownershipRequired']);
    require('../lib/account-profile').bindIdentity(dbPath, config, true);
    const summary = await handlers['finance:get'](null, {});
    assert.equal(summary.ok, true);
    assert.equal(summary.canExport, false);
    config.estCustomerNumber = '7654321';
    const mismatch = await handlers['finance:get'](null, {});
    assert.equal(mismatch.code, 'PROFILE_ACCOUNT_MISMATCH');
    assert.equal(mismatch.error, english['finance.accountMismatch']);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}
(async () => {
  assertLayoutContracts();
  await testFinance();
  await testSchedules();
  await testWorkflowControls();
  await testFinancialOwnershipMessages();
  console.log(
    'Expanded UI panels: DOM structure, checkbox/badge CSS, schedule visibility and passwords, financial evidence/availability, setup guidance and submission controls passed (no browser).',
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
