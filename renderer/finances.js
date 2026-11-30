'use strict';

(() => {
  const $ = (id) => document.getElementById(id);
  const context = window.RendererContext;
  const tr = (key) => window.tr(key);
  const locale = () => document.documentElement.lang || 'en-CA';
  let isolated = context.state.isolatedTestMode === true;
  let report = null;
  let canExport = false;
  let busy = false;
  let request = 0;
  const dateValue = (date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const now = new Date();
  $('financeFrom').value = dateValue(
    new Date(now.getFullYear(), now.getMonth(), 1),
  );
  $('financeThrough').value = dateValue(
    new Date(now.getFullYear(), now.getMonth() + 1, 0),
  );

  const money = (amount, currency) =>
    !Number.isSafeInteger(amount)
      ? tr('common.unavailable')
      : new Intl.NumberFormat(locale(), { style: 'currency', currency }).format(
          amount / 100,
        );
  function range() {
    return {
      from: $('financeFrom').value || undefined,
      through: $('financeThrough').value || undefined,
    };
  }
  function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  }
  function updateAvailability() {
    $('financeRefresh').disabled = busy;
    $('financeFrom').disabled = busy;
    $('financeThrough').disabled = busy;
    for (const format of ['csv', 'html'])
      $(`financeExport${format}`).disabled =
        busy || !report || !canExport || isolated;
    $('financeOutcomeFields').disabled = busy || !report;
    $('financeSave').disabled = busy || !report;
    $('financeAvailability').hidden = !isolated;
    $('financeAvailability').textContent = isolated
      ? tr('finance.isolatedExports')
      : '';
  }
  function render() {
    const root = $('financialSummary');
    root.replaceChildren();
    if (!report) return;
    root.appendChild(
      node('p', `${tr('finance.account')}: ${report.account}`, 'settings-note'),
    );
    const cards = node('div', undefined, 'financial-cards');
    function card(label, values) {
      const item = node('div', undefined, 'stat');
      const value = node('div', undefined, 'num');
      for (const text of values) value.appendChild(node('span', text));
      item.append(value, node('div', tr(label), 'label'));
      cards.appendChild(item);
    }
    // Keep issued and received separate; never sum the same payment twice.
    for (const [field, label] of [
      ['receivedMinor', 'finance.receivedAmount'],
      ['issuedMinor', 'finance.issuedAmount'],
    ]) {
      const amounts = report.totals.filter((row) =>
        Number.isSafeInteger(row[field]),
      );
      card(
        label,
        amounts.length
          ? amounts.map(
              (row) => `${row.currency} ${money(row[field], row.currency)}`,
            )
          : [tr('common.unavailable')],
      );
    }
    card('finance.pending', [
      String(report.counts.pending ?? tr('common.unavailable')),
    ]);
    card('finance.approvalRate', [
      Number.isFinite(report.approvalRate)
        ? new Intl.NumberFormat(locale(), {
            style: 'percent',
            maximumFractionDigits: 0,
          }).format(report.approvalRate)
        : tr('common.unavailable'),
    ]);
    root.appendChild(cards);
    root.appendChild(node('p', tr('finance.amountHelp'), 'settings-note'));
    if (report.totals.some((row) => row.unknownAmounts > 0))
      root.appendChild(
        node('p', tr('finance.incompleteAmounts'), 'settings-note'),
      );
    root.appendChild(
      node(
        'p',
        [
          'approved',
          'rejected',
          'closed',
          'payment_issued',
          'payment_received',
          'unknown',
        ]
          .map(
            (key) =>
              `${tr(`finance.${key}`)}: ${report.counts[key] ?? tr('common.unavailable')}`,
          )
          .join(' · '),
        'settings-note',
      ),
    );
    if (report.monthly.length) {
      const wrapper = node('div', undefined, 'finance-monthly');
      const table = node('table');
      table.appendChild(node('caption', tr('finance.monthly')));
      const head = node('thead');
      const row = node('tr');
      for (const key of [
        'finance.month',
        'finance.currency',
        'finance.issuedAmount',
        'finance.receivedAmount',
      ]) {
        const cell = node('th', tr(key));
        cell.scope = 'col';
        row.appendChild(cell);
      }
      head.appendChild(row);
      table.appendChild(head);
      const body = node('tbody');
      for (const entry of report.monthly) {
        const line = node('tr');
        for (const value of [
          entry.month,
          entry.currency === 'unknown'
            ? tr('common.unavailable')
            : entry.currency,
          money(entry.issuedMinor, entry.currency),
          money(entry.receivedMinor, entry.currency),
        ])
          line.appendChild(node('td', value));
        body.appendChild(line);
      }
      table.appendChild(body);
      wrapper.appendChild(table);
      root.appendChild(wrapper);
    }
  }
  async function refresh() {
    const current = ++request;
    busy = true;
    report = null;
    render();
    updateAvailability();
    try {
      const response = await window.cpApp.financialSummary(range());
      if (current !== request) return;
      report = response.ok ? response.report : null;
      canExport = response.ok && response.canExport === true;
      $('financeMessage').textContent = response.ok ? '' : response.error;
      render();
    } catch (_) {
      if (current === request)
        $('financeMessage').textContent = tr('finance.loadFailed');
    } finally {
      if (current === request) {
        busy = false;
        updateAvailability();
      }
    }
  }
  $('financePanel').addEventListener('toggle', () => {
    if ($('financePanel').open) refresh();
  });
  $('financeRefresh').addEventListener('click', refresh);
  for (const id of ['financeFrom', 'financeThrough'])
    $(id).addEventListener('change', refresh);
  $('financeRecord').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy || !report) return;
    const input = Object.fromEntries(new FormData(event.target));
    input.verified = $('financeVerified').checked;
    busy = true;
    updateAvailability();
    try {
      const response = await window.cpApp.recordFinancialOutcome(input);
      if (response.ok) {
        $('financeVerified').checked = false;
        await refresh();
        $('financeMessage').textContent = tr('finance.saved');
      } else $('financeMessage').textContent = response.error;
    } catch (_) {
      $('financeMessage').textContent = tr('finance.saveFailed');
    } finally {
      busy = false;
      updateAvailability();
    }
  });
  for (const format of ['csv', 'html'])
    $(`financeExport${format}`).addEventListener('click', async () => {
      if (busy || !report || !canExport || isolated) return;
      busy = true;
      updateAvailability();
      try {
        const response = await window.cpApp.exportFinancialReport({
          ...range(),
          format,
        });
        $('financeMessage').textContent = response.ok
          ? response.path
          : response.canceled
            ? ''
            : response.error;
      } catch (_) {
        $('financeMessage').textContent = tr('finance.exportFailed');
      } finally {
        busy = false;
        updateAvailability();
      }
    });
  context.events.on('config:loaded', (config) => {
    isolated = config.isolatedTestMode === true;
    updateAvailability();
  });
  context.events.on('locale:changed', () => {
    render();
    updateAvailability();
    if ($('financePanel').open) refresh();
  });
  updateAvailability();
})();
