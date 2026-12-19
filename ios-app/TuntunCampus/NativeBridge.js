// Runs only in the main frame, in WebKit's isolated client world.
(() => {
  'use strict';
  const send = type => window.webkit.messageHandlers.campus.postMessage(type).catch(() => {});
  let editing;
  let shareDeadline = 0;
  // Keep the final consent check outside the page's JavaScript world.
  window.takePosterGesture = () => {
    const valid = performance.now() < shareDeadline;
    shareDeadline = 0;
    return valid;
  };

  function canEdit(node) {
    return node?.matches('textarea, input[type="text"], input:not([type]), input[type="search"]')
      && !node.readOnly && !node.disabled && !!node.getClientRects().length;
  }
  function pickField() {
    const modal = document.querySelector('dialog[open]');
    const scope = modal || document;
    const active = document.activeElement;
    if (scope.contains(active) && canEdit(active)) return active;
    for (const selector of ['#draft', '#chat-input', 'textarea', 'input']) {
      for (const node of scope.querySelectorAll(selector)) if (canEdit(node)) return node;
    }
    return null;
  }

  window.tuntunVoice = {
    begin(id) {
      const field = pickField();
      if (!field) return false;
      const value = field.value;
      const focused = document.activeElement === field;
      const start = focused ? field.selectionStart : value.length;
      const end = focused ? field.selectionEnd : value.length;
      editing = { id, field, last: value, prefix: value.slice(0, start), suffix: value.slice(end) };
      return true;
    },
    write(id, text) {
      const e = editing;
      // Never write a late result into a new conversation or replace manual edits.
      if (!e || id !== e.id || !e.field.isConnected || !canEdit(e.field) ||
          e.field.value !== e.last || pickField() !== e.field) return false;
      const limit = e.field.maxLength;
      const room = limit < 0 ? text.length : Math.max(0, limit - e.prefix.length - e.suffix.length);
      const value = e.prefix + text.slice(0, room) + e.suffix;
      e.field.value = value;
      e.last = e.field.value;
      const caret = e.last.length - e.suffix.length;
      e.field.setSelectionRange(caret, caret);
      e.field.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    },
    end(id) { if (id === editing?.id) editing = null; }
  };

  document.addEventListener('click', event => {
    if (!event.isTrusted) return;
    shareDeadline = performance.now() + 5000;
    const button = event.target.closest?.('button, [data-do]');
    if (!button || button.disabled) return;
    const action = button.dataset.do || '';
    if (action === 'speech') {
      event.preventDefault();
      event.stopImmediatePropagation();
      send('microphone');
    } else if (/^(submitOrder|confirmGrant|approveChange|confirm|approve|authorize|accept)/i.test(action)
      || /确认授权|同意授权|确认发单/.test(button.textContent)) {
      send('impact');
    }
  }, true);
  document.addEventListener('input', event => {
    if (event.isTrusted && editing) {
      editing = null;
      send('stopVoice');
    }
  }, true);
  document.addEventListener('submit', event => {
    if (editing) { editing = null; send('stopVoice'); }
    if (event.isTrusted && event.target.matches('#composer, [data-form="chat"]')) send('impact');
  }, true);
  window.addEventListener('offline', () => send('check'));
  window.addEventListener('online', () => send('check'));
  window.tuntunResume = (sync = true) => {
    if (document.getElementById('retry')) return false;
    // The app's own subscriber re-syncs on visibilitychange and owns its SSE cursor.
    if (sync) document.dispatchEvent(new Event('visibilitychange'));
    return true;
  };
})();
