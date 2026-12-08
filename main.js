// Bases deletes table cells that are scrolled out of view, so CSS can't pin the first column.
// This draws its own cell at the start of each rendered row and of the header, kept in place
// with position: sticky, and shows it only once the table is scrolled sideways.
// shortcut: relies on Bases internals (controller.view, rows[].entry, updateVirtualDisplay),
// which aren't public API; an Obsidian update can break it.
const { Plugin } = require('obsidian');

const PIN = 'ffc-pin';

module.exports = class FreezeFirstColumn extends Plugin {
  onload() {
    this.hooked = new WeakSet();
    this.patch = null;
    this.app.workspace.onLayoutReady(() => this.scan());
    this.registerEvent(this.app.workspace.on('layout-change', () => this.scan()));
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.scan()));
    // Switching views inside a base swaps the table without a workspace event.
    this.registerInterval(window.setInterval(() => this.scan(), 1500));
  }

  onunload() {
    if (this.patch) this.patch.proto.updateVirtualDisplay = this.patch.orig;
    document.querySelectorAll('.' + PIN).forEach((el) => el.remove());
  }

  scan() {
    for (const leaf of this.app.workspace.getLeavesOfType('bases')) {
      const view = leaf.view?.controller?.view;
      if (view?.type === 'table' && view.scrollEl && view.rows) this.hook(view);
    }
  }

  hook(view) {
    if (!this.patch) {
      const proto = Object.getPrototypeOf(view);
      const orig = proto.updateVirtualDisplay;
      if (typeof orig !== 'function') return;
      const plugin = this;
      proto.updateVirtualDisplay = function (...args) {
        const result = orig.apply(this, args);
        plugin.safeSync(this);
        return result;
      };
      this.patch = { proto, orig };
    }
    if (!this.hooked.has(view)) {
      this.hooked.add(view);
      this.registerDomEvent(view.scrollEl, 'scroll', () => this.safeSync(view), { passive: true });
    }
    this.safeSync(view);
  }

  safeSync(view) {
    try {
      this.sync(view);
    } catch (e) {
      console.error('freeze-first-column', e);
    }
  }

  sync(view) {
    const prop = view.config?.getOrder?.()?.[0];
    if (!prop || !view.scrollEl?.isConnected) return;

    // Read the real first column while Bases still draws it; its width and label carry over.
    const headCell = view.theadEl?.querySelector(`.bases-tr > .bases-td:not(.${PIN})`);
    if (headCell && parseFloat(headCell.style.insetInlineStart || '0') === 0) {
      view.ffcWidth = headCell.offsetWidth;
      view.ffcLabel = headCell.querySelector('.bases-table-header-name')?.textContent;
    }
    const width = view.ffcWidth || 200;
    const show = view.scrollEl.scrollLeft > 0;

    const headRow = view.theadEl?.querySelector('.bases-tr');
    if (headRow) {
      const label = view.ffcLabel || view.config.getDisplayName?.(prop) || prop;
      this.pin(headRow, label, width, show, null);
    }
    for (const row of view.rows) {
      if (!row?.el || !row.entry) continue;
      this.pin(row.el, this.text(row.entry, prop), width, show, row.entry.file?.path);
    }
  }

  text(entry, prop) {
    if (prop === 'file.name') return entry.file?.basename ?? '';
    const value = entry.getValue?.(prop);
    return value == null ? '' : String(value.toString());
  }

  pin(rowEl, text, width, show, path) {
    let el = rowEl.querySelector(`:scope > .${PIN}`);
    if (!el) {
      el = createDiv({ cls: PIN });
      el.addEventListener('click', (evt) => {
        const target = el.dataset.path;
        if (target) this.app.workspace.openLinkText(target, '', evt.ctrlKey || evt.metaKey);
      });
      rowEl.prepend(el);
    }
    el.toggleClass('is-hidden', !show);
    el.style.width = `${width}px`;
    if (el.textContent !== text) el.textContent = text;
    el.title = text;
    if (path) el.dataset.path = path;
    else delete el.dataset.path;
  }
};
