'use strict';
(function publish(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.HistoryResolution = api;
})(typeof window !== 'undefined' ? window : globalThis, () => {
  function requestEvidence(document, tr, action) {
    return new Promise((resolve) => {
      const previous = document.activeElement;
      const dialog = document.createElement('dialog');
      dialog.className = 'modal-card history-resolution';
      dialog.setAttribute(
        'aria-label',
        tr(
          action === 'submitted'
            ? 'history.resolveSubmitted'
            : 'history.retryStep2',
        ),
      );
      const form = document.createElement('form');
      const title = document.createElement('h2');
      title.textContent = tr(
        action === 'submitted'
          ? 'history.resolveSubmitted'
          : 'history.retryStep2',
      );
      form.append(title);
      function field(name, label, type = 'text') {
        const wrapper = document.createElement('label');
        const text = document.createElement('span');
        text.textContent = tr(label);
        const input = document.createElement('input');
        input.name = name;
        input.type = type;
        input.required = true;
        input.autocomplete = 'off';
        wrapper.append(text, input);
        form.append(wrapper);
        return input;
      }
      const confirmation =
        action === 'submitted'
          ? field('confirmation', 'history.confirmation')
          : null;
      if (confirmation) confirmation.maxLength = 256;
      const note = field(
        'note',
        action === 'submitted'
          ? 'history.verificationEvidence'
          : 'history.verifyNoSubmission',
      );
      note.minLength = 10;
      note.maxLength = 4096;
      const verified = field(
        'verified',
        action === 'submitted'
          ? 'history.confirmVerified'
          : 'history.verifyRetry',
        'checkbox',
      );
      const actions = document.createElement('div');
      actions.className = 'modal-actions';
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'secondary';
      cancel.textContent = tr('action.cancel');
      cancel.addEventListener('click', () => dialog.close());
      const save = document.createElement('button');
      save.type = 'submit';
      save.textContent = tr('history.saveResolution');
      actions.append(cancel, save);
      form.append(actions);
      dialog.append(form);
      let result = null;
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        if (
          !form.reportValidity() ||
          !verified.checked ||
          note.value.trim().length < 10 ||
          (confirmation && !confirmation.value.trim())
        )
          return;
        result = {
          verified: true,
          note: note.value.trim(),
          ...(confirmation
            ? { confirmationNumber: confirmation.value.trim() }
            : { noSubmissionConfirmed: true }),
        };
        dialog.close();
      });
      dialog.addEventListener(
        'close',
        () => {
          dialog.remove();
          previous?.focus?.();
          resolve(result);
        },
        { once: true },
      );
      document.body.append(dialog);
      dialog.showModal();
    });
  }
  return { requestEvidence };
});
