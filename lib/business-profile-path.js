'use strict';
const fs = require('fs');
const path = require('path');
function selectBusinessProfile(app, env = process.env) {
  const name = env.CANADA_POST_CLAIM_RUNNER_BUSINESS_PROFILE;
  if (!name) return null;
  if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(name))
    throw new Error(
      'Business profile name must contain 1–48 lowercase letters, digits or hyphens.',
    );
  if (
    env.CANADA_POST_CLAIM_RUNNER_USER_DATA_DIR ||
    env.CANADA_POST_CLAIM_RUNNER_ISOLATED_TEST_CONFIRM
  )
    throw new Error(
      'Business profiles cannot be combined with isolated test overrides.',
    );
  const base = `${app.getPath('userData')}-business-profiles`;
  const root = path.join(base, name);
  for (const directory of [base, root]) {
    if (fs.existsSync(directory) && fs.lstatSync(directory).isSymbolicLink())
      throw new Error('Business profile paths must not be symbolic links.');
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  }
  app.setPath('userData', root);
  app.setPath('sessionData', root);
  for (const field of ['cache', 'crashDumps']) {
    const directory = path.join(root, field);
    fs.mkdirSync(directory, { mode: 0o700, recursive: true });
    app.setPath(field, directory);
  }
  if (app.setAppLogsPath) app.setAppLogsPath(path.join(root, 'logs'));
  return { name, root };
}
module.exports = { selectBusinessProfile };
