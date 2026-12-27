import clsx from 'clsx';
import { ArrowDown, ArrowUp, ChevronRight, Copy, FilePlus, FolderPlus, Pencil, Pin, PinOff, Trash2 } from 'lucide-react';
import { useState, type DragEvent, type KeyboardEvent } from 'react';
import { isRunnable } from '@/core/languages/registry';
import { childrenOf, descendantsOf, indexIn, nameProblem, type VfsNode } from '@/core/vfs/vfs';
import { attempt } from '@/state/actions';
import { useLayout } from '@/state/layout';
import { addNode, duplicateItem, moveItem, openFile, removeItem, renameItem, setEntry, useWorkspace } from '@/state/workspace';
import { ConfirmDialog, ContextMenuArea, IconButton, Tip, type MenuEntry } from '@/ui/controls';
import { FileIcon } from '@/ui/FileIcon';
import { t } from '@/ui/strings';

type Draft = { kind: VfsNode['kind']; parentId: string | null } | { renaming: string };

interface TreeState {
  draft: Draft | null;
  setDraft(draft: Draft | null): void;
  expanded: ReadonlySet<string>;
  toggle(id: string, open?: boolean): void;
  selected: string | null;
  select(id: string): void;
  askDelete(node: VfsNode): void;
  drop: { id: string; position: 'before' | 'inside' | 'after' } | null;
  setDrop(drop: TreeState['drop']): void;
}

const DRAG_TYPE = 'application/x-codelab-node';

export function Explorer() {
  const nodes = useWorkspace((s) => s.project?.nodes);
  const activeId = useWorkspace((s) => s.project?.activeId ?? null);
  const readOnly = useWorkspace((s) => s.readOnly);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [selected, setSelected] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<VfsNode | null>(null);
  const [drop, setDrop] = useState<TreeState['drop']>(null);
  if (!nodes) return null;

  const expanded = new Set(Object.values(nodes).filter((n) => n.kind === 'folder' && !collapsed.has(n.id)).map((n) => n.id));
  const tree: TreeState = {
    draft,
    setDraft,
    expanded,
    toggle: (id, open) =>
      setCollapsed((current) => {
        const next = new Set(current);
        if (open ?? next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      }),
    selected: selected && nodes[selected] ? selected : activeId,
    select: setSelected,
    askDelete: setDeleting,
    drop,
    setDrop,
  };
  /** New items go to the selected folder, or next to the selected file. */
  const target = tree.selected ? nodes[tree.selected] : undefined;
  const parentId = target ? (target.kind === 'folder' ? target.id : target.parentId) : null;
  const create = (kind: VfsNode['kind']) => {
    if (parentId) tree.toggle(parentId, true);
    setDraft({ kind, parentId });
  };
  const insideCount = deleting ? descendantsOf(nodes, deleting.id).filter((id) => nodes[id]?.kind === 'file').length : 0;

  return (
    <nav aria-label={t.explorer.title} className="flex h-full min-w-0 flex-col bg-surface">
      <header className="flex h-9 shrink-0 items-center justify-between border-b border-line pr-1 pl-3">
        <h2 className="text-sm font-semibold">{t.explorer.title}</h2>
        <div className="flex">
          <IconButton icon={FilePlus} label={t.newFile} disabled={readOnly} onClick={() => create('file')} />
          <IconButton icon={FolderPlus} label={t.newFolder} disabled={readOnly} onClick={() => create('folder')} />
        </div>
      </header>
      <div
        role="tree"
        aria-label={t.explorer.title}
        className="min-h-0 flex-1 overflow-y-auto py-1.5"
        onDragOver={(event) => event.dataTransfer.types.includes(DRAG_TYPE) && event.preventDefault()}
        onDrop={(event) => {
          const id = event.dataTransfer.getData(DRAG_TYPE);
          if (id && event.target === event.currentTarget) attempt(() => moveItem(id, null, Infinity));
          setDrop(null);
        }}
      >
        <Branch parentId={null} depth={0} tree={tree} />
        {!Object.keys(nodes).length && !draft && <p className="px-3 py-2 text-muted">{t.explorer.empty}</p>}
      </div>
      <ConfirmDialog
        open={deleting !== null}
        title={t.explorer.deleteTitle(deleting?.name ?? '')}
        description={deleting?.kind === 'folder' ? t.explorer.deleteFolder(insideCount) : t.explorer.deleteFile}
        action={t.explorer.delete}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && attempt(() => removeItem(deleting.id))}
      />
    </nav>
  );
}

function Branch({ parentId, depth, tree }: { parentId: string | null; depth: number; tree: TreeState }) {
  const nodes = useWorkspace((s) => s.project?.nodes) ?? {};
  const { draft } = tree;
  return (
    <>
      {childrenOf(nodes, parentId).map((node) => (
        <Row key={node.id} node={node} depth={depth} tree={tree} />
      ))}
      {draft && 'kind' in draft && draft.parentId === parentId && (
        <NameInput
          depth={depth}
          kind={draft.kind}
          parentId={parentId}
          onDone={(name) => {
            tree.setDraft(null);
            if (name) attempt(() => tree.select(addNode({ parentId, name, kind: draft.kind }).id));
          }}
        />
      )}
    </>
  );
}

function Row({ node, depth, tree }: { node: VfsNode; depth: number; tree: TreeState }) {
  const nodes = useWorkspace((s) => s.project?.nodes) ?? {};
  const active = useWorkspace((s) => s.project?.activeId === node.id);
  const pinned = useWorkspace((s) => s.project?.entryId === node.id);
  const canPin = useWorkspace((s) => s.project?.mode !== 'web') && isRunnable(node.name);
  const dirty = useWorkspace((s) => s.dirty.has(node.id));
  const readOnly = useWorkspace((s) => s.readOnly);
  const isFolder = node.kind === 'folder';
  const open = tree.expanded.has(node.id);
  const index = indexIn(nodes, node.id);
  const siblings = childrenOf(nodes, node.parentId).length;

  if (tree.draft && 'renaming' in tree.draft && tree.draft.renaming === node.id) {
    return (
      <NameInput
        depth={depth}
        kind={node.kind}
        parentId={node.parentId}
        node={node}
        onDone={(name) => {
          tree.setDraft(null);
          if (name && name !== node.name) attempt(() => renameItem(node.id, name));
        }}
      />
    );
  }

  const activate = () => {
    tree.select(node.id);
    if (isFolder) tree.toggle(node.id);
    else {
      openFile(node.id);
      useLayout.getState().set({ mobileView: 'editor' });
    }
  };
  const createInside = (kind: VfsNode['kind']) => {
    tree.toggle(node.id, true);
    tree.setDraft({ kind, parentId: node.id });
  };
  const items: MenuEntry[] = [
    ...(isFolder
      ? [
          { label: t.newFile, icon: FilePlus, disabled: readOnly, onSelect: () => createInside('file') },
          { label: t.newFolder, icon: FolderPlus, disabled: readOnly, onSelect: () => createInside('folder') },
          null,
        ]
      : []),
    ...(canPin ? [{ label: pinned ? t.explorer.unpin : t.explorer.pin, icon: pinned ? PinOff : Pin, disabled: readOnly, onSelect: () => setEntry(pinned ? null : node.id) }, null] : []),
    { label: t.explorer.rename, icon: Pencil, keys: 'F2', disabled: readOnly, onSelect: () => tree.setDraft({ renaming: node.id }) },
    { label: t.explorer.duplicate, icon: Copy, disabled: readOnly, onSelect: () => attempt(() => duplicateItem(node.id)) },
    { label: t.explorer.moveUp, icon: ArrowUp, keys: 'Alt+↑', disabled: readOnly || index === 0, onSelect: () => attempt(() => moveItem(node.id, node.parentId, index - 1)) },
    { label: t.explorer.moveDown, icon: ArrowDown, keys: 'Alt+↓', disabled: readOnly || index === siblings - 1, onSelect: () => attempt(() => moveItem(node.id, node.parentId, index + 1)) },
    null,
    { label: t.explorer.delete, icon: Trash2, keys: 'Delete', danger: true, disabled: readOnly, onSelect: () => tree.askDelete(node) },
  ];

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const rows = [...(event.currentTarget.closest('[role="tree"]')?.querySelectorAll<HTMLElement>('[role="treeitem"]') ?? [])];
    const focusRow = (step: number) => rows[rows.indexOf(event.currentTarget) + step]?.focus();
    const actions: Record<string, () => void> = {
      ArrowDown: () => (event.altKey ? !readOnly && index < siblings - 1 && attempt(() => moveItem(node.id, node.parentId, index + 1)) : focusRow(1)),
      ArrowUp: () => (event.altKey ? !readOnly && index > 0 && attempt(() => moveItem(node.id, node.parentId, index - 1)) : focusRow(-1)),
      ArrowRight: () => (isFolder && !open ? tree.toggle(node.id, true) : focusRow(1)),
      ArrowLeft: () => (isFolder && open ? tree.toggle(node.id, false) : rows.find((row) => row.dataset.node === node.parentId)?.focus()),
      Enter: activate,
      ' ': activate,
      F2: () => !readOnly && tree.setDraft({ renaming: node.id }),
      Delete: () => !readOnly && tree.askDelete(node),
    };
    const action = actions[event.key];
    if (!action || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    action();
  };

  const positionOf = (event: DragEvent<HTMLElement>): 'before' | 'inside' | 'after' => {
    const { top, height } = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientY - top) / height;
    if (isFolder) return ratio < 0.25 ? 'before' : ratio > 0.75 && !open ? 'after' : 'inside';
    return ratio < 0.5 ? 'before' : 'after';
  };
  const dropping = tree.drop?.id === node.id ? tree.drop.position : null;

  return (
    <>
      <ContextMenuArea items={items}>
        <div
          role="treeitem"
          tabIndex={tree.selected === node.id ? 0 : -1}
          data-node={node.id}
          aria-level={depth + 1}
          aria-selected={active}
          aria-expanded={isFolder ? open : undefined}
          aria-label={node.name}
          draggable={!readOnly}
          onClick={activate}
          onKeyDown={onKeyDown}
          onDragStart={(event) => {
            event.dataTransfer.setData(DRAG_TYPE, node.id);
            event.dataTransfer.effectAllowed = 'move';
          }}
          onDragOver={(event) => {
            if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
            event.preventDefault();
            event.stopPropagation();
            const position = positionOf(event);
            if (dropping !== position) tree.setDrop({ id: node.id, position });
          }}
          onDragLeave={() => dropping && tree.setDrop(null)}
          onDragEnd={() => tree.setDrop(null)}
          onDrop={(event) => {
            event.preventDefault();
            event.stopPropagation();
            const id = event.dataTransfer.getData(DRAG_TYPE);
            const position = positionOf(event);
            tree.setDrop(null);
            if (!id || id === node.id) return;
            attempt(() => {
              if (position === 'inside') return moveItem(id, node.id, Infinity);
              // Taking the dragged item out first shifts the rows below it by one.
              const from = nodes[id]?.parentId === node.parentId ? indexIn(nodes, id) : Infinity;
              const to = index + (position === 'after' ? 1 : 0);
              moveItem(id, node.parentId, from < to ? to - 1 : to);
            });
          }}
          style={{ paddingLeft: 10 + depth * 14 }}
          className={clsx(
            'relative flex h-[26px] cursor-default items-center gap-1.5 pr-3 select-none pointer-coarse:h-10',
            active ? 'bg-raised text-text' : 'text-muted hover:bg-raised/60 hover:text-text',
            dropping === 'inside' && 'bg-selection',
            dropping === 'before' && 'shadow-[inset_0_2px_0_var(--c-accent)]',
            dropping === 'after' && 'shadow-[inset_0_-2px_0_var(--c-accent)]',
          )}
        >
          {isFolder ? <ChevronRight size={14} aria-hidden className={clsx('mx-px shrink-0 transition-transform duration-100', open && 'rotate-90')} /> : <FileIcon name={node.name} />}
          <span className="min-w-0 flex-1 truncate">{node.name}</span>
          {pinned && (
            <Tip label={t.explorer.pinned}>
              <Pin size={12} className="shrink-0 text-accent" aria-label={t.explorer.pinned} />
            </Tip>
          )}
          {dirty && <span role="img" aria-label={t.explorer.unsaved} className="size-1.5 shrink-0 rounded-full bg-accent" />}
        </div>
      </ContextMenuArea>
      {isFolder && open && <Branch parentId={node.id} depth={depth + 1} tree={tree} />}
    </>
  );
}

function NameInput(props: { depth: number; kind: VfsNode['kind']; parentId: string | null; node?: VfsNode; onDone(name: string | null): void }) {
  const { depth, kind, parentId, node, onDone } = props;
  const nodes = useWorkspace((s) => s.project?.nodes) ?? {};
  const [name, setName] = useState(node?.name ?? '');
  const [touched, setTouched] = useState(false);
  const problem = nameProblem(nodes, parentId, name, kind, node?.id);
  const visible = touched && name && problem;
  return (
    <div className="px-2 py-px" style={{ paddingLeft: 8 + depth * 14 }}>
      <input
        autoFocus
        aria-label={kind === 'file' ? 'File name' : 'Folder name'}
        aria-invalid={Boolean(visible)}
        value={name}
        placeholder={kind === 'file' ? t.explorer.filePlaceholder : t.explorer.folderPlaceholder}
        spellCheck={false}
        autoCapitalize="off"
        className={clsx('h-6 w-full rounded border bg-bg px-1.5 text-text outline-none placeholder:text-muted', visible ? 'border-error' : 'border-accent')}
        onFocus={(event) => {
          const dot = name.lastIndexOf('.');
          event.target.setSelectionRange(0, dot > 0 ? dot : name.length);
        }}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Escape') onDone(null);
          if (event.key !== 'Enter') return;
          if (problem) setTouched(true);
          else onDone(name);
        }}
        onBlur={() => onDone(problem ? null : name)}
      />
      {visible && <p role="alert" className="py-1 text-xs text-error">{problem}</p>}
    </div>
  );
}
