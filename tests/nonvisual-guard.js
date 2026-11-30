'use strict';
// Inherited by worker processes. Tests may contact loopback fixtures only.
const net = require('net');
const original = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const values = Array.isArray(args[0]) ? args[0] : args;
  const options = values[0] && typeof values[0] === 'object' ? values[0] : null;
  const host =
    options?.host || (typeof values[1] === 'string' ? values[1] : 'localhost');
  if (!['localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0'].includes(host))
    throw new Error(`Non-visual tests cannot contact external host: ${host}`);
  return original.apply(this, args);
};
const child = require('child_process');
for (const method of ['spawn', 'spawnSync', 'execFile', 'execFileSync']) {
  const run = child[method];
  child[method] = function (command, ...args) {
    if (
      /electron|\.AppImage$|chromium|chrome(?:\.exe)?$/i.test(String(command))
    )
      throw new Error(
        'Non-visual tests cannot launch application or browser binaries.',
      );
    return run.call(this, command, ...args);
  };
}
