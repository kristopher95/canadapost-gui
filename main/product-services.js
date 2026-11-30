'use strict';

const fs = require('fs');
const outcomes = require('../lib/claim-outcomes');
const reports = require('../lib/financial-report');
function registerProductServices({
  register,
  dbPath,
  readConfig,
  coordinator,
  dialog,
  windowProvider,
  isolated,
  tr,
}) {
  const safely =
    (callback) =>
    async (_event, payload = {}) => {
      try {
        return await callback(payload);
      } catch (error) {
        return {
          ok: false,
          code: error.message,
          error: tr(
            [
              'PROFILE_ACCOUNT_REQUIRED',
              'PROFILE_VERIFICATION_REQUIRED',
            ].includes(error.message)
              ? 'finance.ownershipRequired'
              : error.message === 'PROFILE_ACCOUNT_MISMATCH'
                ? 'finance.accountMismatch'
                : `product.${error.message}`,
            {},
            error.message,
          ),
        };
      }
    };
  register(
    'finance:get',
    safely((range) => ({
      ok: true,
      report: outcomes.financialSummary(dbPath, readConfig(), range),
      canExport: !isolated,
    })),
  );
  register(
    'finance:record',
    safely((input) =>
      coordinator.run('authoritative_data_mutation', () => {
        return {
          ok: true,
          result: outcomes.recordOutcome(dbPath, readConfig(), input),
        };
      }),
    ),
  );
  register(
    'finance:export',
    safely((input) =>
      coordinator.run('authoritative_data_mutation', async () => {
        if (isolated) throw new Error('FINANCE_EXPORT_ISOLATED');
        if (!['csv', 'html'].includes(input.format))
          throw new Error('FINANCE_FORMAT_INVALID');
        const report = outcomes.financialSummary(dbPath, readConfig(), input);
        const choice = await dialog.showSaveDialog(windowProvider(), {
          title: tr('finance.title'),
          defaultPath: `recovery-${report.from}-${report.through}.${input.format}`,
          filters: [
            { name: input.format.toUpperCase(), extensions: [input.format] },
          ],
        });
        if (choice.canceled || !choice.filePath)
          return { ok: false, canceled: true };
        fs.writeFileSync(
          choice.filePath,
          input.format === 'csv'
            ? reports.exportCsv(report, readConfig().locale)
            : reports.exportHtml(report, readConfig().locale),
          { mode: 0o600 },
        );
        return { ok: true, path: choice.filePath };
      }),
    ),
  );
}
module.exports = { registerProductServices };
