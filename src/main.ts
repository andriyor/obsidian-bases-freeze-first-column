// Bases deletes table cells that are scrolled out of view, so CSS can't pin the first column.
// This draws its own cell at the start of each rendered row and of the header, kept in place
// with position: sticky, and shows it only once the table is scrolled sideways.
// shortcut: relies on Bases internals (controller.view, rows[].entry, updateVirtualDisplay),
// which aren't public API; an Obsidian update can break it.
import { BasesEntry, Plugin } from 'obsidian';

const PIN = 'ffc-pin';

// The parts of Bases' internal table view this plugin reads.
interface TableRow {
	el?: HTMLElement;
	entry?: BasesEntry;
}

interface TableView {
	type?: string;
	scrollEl?: HTMLElement;
	theadEl?: HTMLElement;
	rows?: TableRow[];
	config?: {
		getOrder?: () => string[];
		getDisplayName?: (prop: string) => string;
	};
	updateVirtualDisplay?: (...args: unknown[]) => unknown;
	ffcWidth?: number;
	ffcLabel?: string | null;
}

interface BasesLeafView {
	controller?: { view?: TableView };
}

type UpdateVirtualDisplay = (this: TableView, ...args: unknown[]) => unknown;

export default class FreezeFirstColumn extends Plugin {
	private hooked = new WeakSet<TableView>();
	private patch: { proto: TableView; orig: UpdateVirtualDisplay } | null = null;

	onload() {
		this.app.workspace.onLayoutReady(() => this.scan());
		this.registerEvent(this.app.workspace.on('layout-change', () => this.scan()));
		this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.scan()));
		// Switching views inside a base swaps the table without a workspace event.
		this.registerInterval(window.setInterval(() => this.scan(), 1500));
	}

	onunload() {
		if (this.patch) this.patch.proto.updateVirtualDisplay = this.patch.orig;
		document.querySelectorAll(`.${PIN}`).forEach((el) => el.remove());
	}

	private scan() {
		for (const leaf of this.app.workspace.getLeavesOfType('bases')) {
			const view = (leaf.view as unknown as BasesLeafView).controller?.view;
			if (view?.type === 'table' && view.scrollEl && view.rows) this.hook(view);
		}
	}

	private hook(view: TableView) {
		if (!this.patch) {
			const proto = Object.getPrototypeOf(view) as TableView;
			const orig = proto.updateVirtualDisplay;
			if (typeof orig !== 'function') return;
			const sync = (v: TableView) => this.safeSync(v);
			proto.updateVirtualDisplay = function (this: TableView, ...args: unknown[]) {
				const result = orig.apply(this, args);
				sync(this);
				return result;
			};
			this.patch = { proto, orig };
		}
		if (!this.hooked.has(view) && view.scrollEl) {
			this.hooked.add(view);
			this.registerDomEvent(view.scrollEl, 'scroll', () => this.safeSync(view), { passive: true });
		}
		this.safeSync(view);
	}

	private safeSync(view: TableView) {
		try {
			this.sync(view);
		} catch (e) {
			console.error('freeze-first-column', e);
		}
	}

	private sync(view: TableView) {
		const prop = view.config?.getOrder?.()[0];
		if (!prop || !view.scrollEl?.isConnected) return;

		// Read the real first column while Bases still draws it; its width and label carry over.
		const headCell = view.theadEl?.querySelector<HTMLElement>(`.bases-tr > .bases-td:not(.${PIN})`);
		if (headCell && parseFloat(headCell.style.insetInlineStart || '0') === 0) {
			view.ffcWidth = headCell.offsetWidth;
			view.ffcLabel = headCell.querySelector('.bases-table-header-name')?.textContent;
		}
		const width = view.ffcWidth || 200;
		const show = view.scrollEl.scrollLeft > 0;

		const headRow = view.theadEl?.querySelector<HTMLElement>('.bases-tr');
		if (headRow) {
			const label = view.ffcLabel || view.config?.getDisplayName?.(prop) || prop;
			this.pin(headRow, label, width, show, null);
		}
		for (const row of view.rows ?? []) {
			if (!row?.el || !row.entry) continue;
			this.pin(row.el, this.text(row.entry, prop), width, show, row.entry.file?.path ?? null);
		}
	}

	private text(entry: BasesEntry, prop: string): string {
		if (prop === 'file.name') return entry.file?.basename ?? '';
		const value = entry.getValue(prop as Parameters<BasesEntry['getValue']>[0]);
		return value == null ? '' : String(value.toString());
	}

	private pin(rowEl: HTMLElement, text: string, width: number, show: boolean, path: string | null) {
		let el = rowEl.querySelector<HTMLElement>(`:scope > .${PIN}`);
		if (!el) {
			const cell = createDiv({ cls: PIN });
			cell.addEventListener('click', (evt) => {
				const target = cell.dataset.path;
				if (target) void this.app.workspace.openLinkText(target, '', evt.ctrlKey || evt.metaKey);
			});
			rowEl.prepend(cell);
			el = cell;
		}
		el.toggleClass('is-hidden', !show);
		el.style.width = `${width}px`;
		if (el.textContent !== text) el.textContent = text;
		el.title = text;
		if (path) el.dataset.path = path;
		else delete el.dataset.path;
	}
}
