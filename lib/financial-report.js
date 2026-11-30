'use strict';

const { rowsToCsv } = require('./archive-tools');
const { translate, loadLocale } = require('./i18n');
function t(locale, key) {
  return translate(loadLocale(locale), key);
}
function escapeHtml(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        char
      ],
  );
}
function reportRows(report, locale) {
  const tr = (key) => t(locale, key);
  return [
    { metric: tr('finance.account'), value: report.account },
    { metric: tr('finance.from'), value: report.from },
    { metric: tr('finance.through'), value: report.through },
    { metric: tr('finance.submitted'), value: report.submitted },
    { metric: tr('finance.resolved'), value: report.resolved },
    { metric: tr('finance.audits'), value: report.audits.runs },
    { metric: tr('finance.checked'), value: report.audits.checked },
    ...report.monthly.flatMap((row) =>
      ['issuedMinor', 'receivedMinor'].map((kind) => ({
        metric: tr(`finance.${kind}`),
        value: row[kind] ?? tr('common.unavailable'),
        currency: row.currency,
        month: row.month,
      })),
    ),
    ...report.events.map((event) => ({
      metric: tr(`finance.${event.outcome}`),
      value: event.amount_minor ?? tr('common.unavailable'),
      currency: event.currency,
      month: event.effective_at,
      tracking: event.trackingNumber,
      reference: event.payment_reference,
      evidence: event.evidence_note,
    })),
    { metric: tr('finance.limitations'), value: tr('finance.limitationsText') },
  ];
}
function exportCsv(report, locale = 'en-CA') {
  return rowsToCsv(
    [
      'metric',
      'value',
      'currency',
      'month',
      'tracking',
      'reference',
      'evidence',
    ],
    reportRows(report, locale),
  );
}
function exportHtml(report, locale = 'en-CA') {
  const rows = reportRows(report, locale);
  return `<!doctype html><html lang="${escapeHtml(locale)}"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${escapeHtml(t(locale, 'finance.title'))}</title><style>body{font:15px system-ui;margin:3rem;color:#17232d}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ccc;padding:.6rem;text-align:left;overflow-wrap:anywhere}h1{font-size:24px}@media print{body{margin:1cm}tr{break-inside:avoid}}</style><h1>${escapeHtml(t(locale, 'finance.title'))}</h1><table>${rows.map((row) => `<tr><th>${escapeHtml(row.metric)}</th><td>${escapeHtml(row.value)}</td><td>${escapeHtml([row.currency, row.month, row.tracking, row.reference, row.evidence].filter(Boolean).join(' · '))}</td></tr>`).join('')}</table></html>`;
}
module.exports = { reportRows, exportCsv, exportHtml };
