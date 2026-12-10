// A small, dependency-free modal built on the native <dialog> element, so it
// gets focus trapping, Escape-to-close and the browser's top layer for free.
//
//   const choice = await openModal({
//     title: 'Save changes?',
//     content: '<p>Some HTML</p>',          // string or a DOM node
//     actions: [
//       { label: 'Cancel', value: false },
//       { label: 'Save', value: true, variant: 'primary' },
//     ],
//   });
//
// The promise resolves to the clicked action's `value`, or null if the modal
// was dismissed (Escape, the ✕, or a click on the backdrop).

import { esc } from './format.js';

export function openModal({ title = '', content = '', actions = [], className = '' }) {
  const dialog = document.createElement('dialog');
  dialog.className = `modal${className ? ` ${className}` : ''}`;
  dialog.innerHTML = `
    <form method="dialog" class="modal-card">
      <header class="modal-head">
        <h3>${esc(title)}</h3>
        <button type="button" class="modal-close" aria-label="Close">✕</button>
      </header>
      <div class="modal-body"></div>
      <footer class="modal-actions"></footer>
    </form>`;

  const body = dialog.querySelector('.modal-body');
  if (content instanceof Node) body.append(content);
  else body.innerHTML = content;

  // One settle point: close the dialog and hand back the chosen value.
  let settle;
  const result = new Promise((resolve) => (settle = resolve));
  let done = false;
  const finish = (value) => {
    if (done) return;
    done = true;
    dialog.close();
    dialog.remove();
    settle(value);
  };

  const footer = dialog.querySelector('.modal-actions');
  for (const a of actions) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = a.label;
    if (a.variant === 'primary') btn.className = 'primary';
    btn.addEventListener('click', () => finish(a.value));
    footer.append(btn);
  }

  dialog.querySelector('.modal-close').addEventListener('click', () => finish(null));
  // Escape fires the dialog's native "cancel" event.
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    finish(null);
  });
  // A click whose target is the dialog itself (not its card) is a backdrop click.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) finish(null);
  });

  document.body.append(dialog);
  dialog.showModal();
  // Prefer the primary action for the initial focus, else the first button.
  (footer.querySelector('.primary') ?? footer.querySelector('button'))?.focus();

  return result;
}

// Convenience wrapper for a yes/no confirmation. Resolves true only if the
// confirm button is clicked; dismissing resolves false.
export function confirmModal({ title, content, confirmLabel = 'Save', cancelLabel = 'Cancel' }) {
  return openModal({
    title,
    content,
    actions: [
      { label: cancelLabel, value: false },
      { label: confirmLabel, value: true, variant: 'primary' },
    ],
  }).then((v) => v === true);
}
