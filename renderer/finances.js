'use strict';

(() => {
  const $ = (id) => document.getElementById(id);
  const tr = (key) => window.tr(key);
  const money = (amount, currency) =>
    amount === null
      ? tr('common.unavailable')
      : new Intl.NumberFormat(document.documentElement.lang || 'en-CA', {
          style: 'currency',
          currency,
        }).format(amount / 100);
  function range() {
    return {
      from: $('financeFrom').value || undefined,
      through: $('financeThrough').value || undefined,
    };
  }
  async function refresh() {
    const response = await window.cpApp.financialSummary(range());
    const root = $('financialSummary');
    root.replaceChildren();
    if (!response.ok) {
      root.textContent = response.error;
      return;
    }
    const report = response.report;
    const lines = [
      `${tr('finance.account')}: ${report.account}`,
      ...[
        'pending',
        'approved',
        'rejected',
        'closed',
        'payment_issued',
        'payment_received',
        'unknown',
      ].map((key) => `${tr(`finance.${key}`)}: ${report.counts[key]}`),
      `${tr('finance.approvalRate')}: ${report.approvalRate === null ? tr('common.unavailable') : `${Math.round(report.approvalRate * 100)}%`}`,
      ...report.totals.map(
        (row) =>
          `${row.currency} · ${tr('finance.issuedAmount')}: ${money(row.issuedMinor, row.currency)} · ${tr('finance.receivedAmount')}: ${money(row.receivedMinor, row.currency)}`,
      ),
      ...report.monthly.map(
        (row) =>
          `${row.month} · ${row.currency} · ${tr('finance.issuedAmount')}: ${money(row.issuedMinor, row.currency)} · ${tr('finance.receivedAmount')}: ${money(row.receivedMinor, row.currency)}`,
      ),
    ];
    if (!report.totals.length)
      lines.push(`${tr('finance.refunds')}: ${tr('common.unavailable')}`);
    for (const text of lines) {
      const p = document.createElement('p');
      p.textContent = text;
      root.appendChild(p);
    }
  }
  $('financePanel')?.addEventListener('toggle', () => {
    if ($('financePanel').open) refresh();
  });
  $('financeRefresh')?.addEventListener('click', refresh);
  $('financeRecord')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = Object.fromEntries(new FormData(event.target));
    input.verified = $('financeVerified').checked;
    const response = await window.cpApp.recordFinancialOutcome(input);
    $('financeMessage').textContent = response.ok
      ? tr('finance.saved')
      : response.error;
    if (response.ok) {
      $('financeVerified').checked = false;
      await refresh();
    }
  });
  for (const format of ['csv', 'html'])
    $(`financeExport${format}`)?.addEventListener('click', async () => {
      const response = await window.cpApp.exportFinancialReport({
        ...range(),
        format,
      });
      $('financeMessage').textContent = response.ok
        ? response.path
        : response.canceled
          ? ''
          : response.error;
    });
})();
