'use strict';
const assert = require('assert');
const { requestEvidence } = require('../renderer/history-resolution');
class Element {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.listeners = {};
    this.value = '';
    this.checked = false;
  }
  append(...children) {
    this.children.push(...children);
  }
  setAttribute() {}
  addEventListener(name, callback) {
    this.listeners[name] = callback;
  }
  showModal() {
    this.open = true;
  }
  reportValidity() {
    return true;
  }
  close() {
    this.open = false;
    this.listeners.close();
  }
  remove() {
    this.removed = true;
  }
}
(async () => {
  let focused = false;
  const document = {
    body: new Element('body'),
    activeElement: { focus: () => (focused = true) },
    createElement: (tag) => new Element(tag),
  };
  const pending = requestEvidence(document, (key) => key, 'retry');
  const dialog = document.body.children[0],
    form = dialog.children[0];
  const fields = form.children
    .flatMap((element) => element.children)
    .filter((element) => element.tag === 'input');
  const note = fields.find((field) => field.name === 'note'),
    verified = fields.find((field) => field.name === 'verified');
  note.value = 'Evidence of no submitted ticket';
  form.listeners.submit({ preventDefault() {} });
  assert(dialog.open, 'unverified evidence cannot close or authorize retry');
  verified.checked = true;
  note.value = 'short';
  form.listeners.submit({ preventDefault() {} });
  assert(dialog.open);
  note.value = 'Verified no ticket after reviewing account';
  form.listeners.submit({ preventDefault() {} });
  const result = await pending;
  assert(result.verified && result.noSubmissionConfirmed);
  assert(focused && dialog.removed);
  const canceled = requestEvidence(document, (key) => key, 'submitted');
  document.body.children[1].close();
  assert.equal(await canceled, null);
  assert(
    !require('fs')
      .readFileSync(require('path').join(__dirname, '../renderer.js'), 'utf8')
      .includes('window.prompt('),
    'Electron resolution must use supported DOM controls',
  );
  console.log(
    'Contextual History evidence collection, verification, cancel and focus restoration passed without a browser.',
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
