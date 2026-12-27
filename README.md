# CodeLab

An interactive code playground that runs entirely in the browser. Write, run and save JavaScript, TypeScript and small web pages. No account, no server.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start the development server at http://localhost:5180 |
| `npm run build` | Type-check and build for production |
| `npm run typecheck` | Check types only |
| `npm test` | Unit tests |
| `npm run test:e2e` | Build and run the browser tests, including accessibility and memory checks (needs Google Chrome) |

To publish it, serve the `dist` folder from any static host over HTTPS, at the root of a domain. The browser needs HTTPS for the clipboard and for detecting a project that is open in two tabs.

## Shortcuts

| Keys | Action |
|---|---|
| Ctrl/Cmd + Enter | Run |
| Ctrl/Cmd + S | Save |
| Ctrl/Cmd + K | Command palette |
| Ctrl/Cmd + B | Show or hide the sidebar |
| Ctrl/Cmd + , | Settings |
| Shift + Alt + F | Format the document |
| Shift + Alt + Z | Focus mode |

While focus is inside a previewed page, the page receives the keys and these shortcuts do not work. Click outside the page first. Monaco's own two-step shortcuts that start with Ctrl/Cmd + K are not available.

In the editor, Tab indents. Press Ctrl + M (Ctrl + Shift + M on a Mac), or choose "Switch what the Tab key does" in the command palette, to make Tab move to the next control instead.

## How code runs

**Scripts** run in a Web Worker created by a hidden iframe with `sandbox="allow-scripts"`. The iframe has an opaque origin and the Worker inherits it, so user code cannot reach CodeLab's page, IndexedDB or localStorage. Each run gets a new Worker.

**Web pages** are combined into one document and shown in an iframe with `sandbox="allow-scripts allow-forms"`. The separate preview window holds the same sandboxed iframe.

Both send console output through a `MessagePort`. CodeLab checks the sender, the run and the shape of every message, and only ever shows it as text.

Network requests are blocked by a Content Security Policy unless the project allows them.

## How the code is organized

| Folder | Responsibility |
|---|---|
| `src/core/toolchain` | TypeScript compiler, module linking and loop checks, in a worker |
| `src/core/execution` | Execution engines: Web Worker for scripts, iframe for pages |
| `src/sandbox` | Code that runs next to the user's code: console bridge and runtimes |
| `src/core/vfs`, `projects`, `storage` | Virtual files, project import and export, IndexedDB |
| `src/core/snippets`, `templates`, `themes`, `commands` | Content, themes and command search |
| `src/editor` | Everything that touches Monaco |
| `src/state` | Zustand stores and the actions that change them |
| `src/features`, `src/ui` | React interface. All interface texts are in `src/ui/strings.ts` |

`src/core` does not use React, so most of it is tested without a browser.

### Adding a language

1. Register it in `src/core/languages/registry.ts` and load its Monaco support in `src/editor/monaco.ts`. It can now be edited.
2. If it compiles to JavaScript, implement `Compiler` (`src/core/toolchain/build.ts`) and return it from the loader in `src/core/toolchain/worker.ts`.
3. If it runs in another way, implement `ExecutionEngine` (`src/core/execution/types.ts`) and add it to the list in `src/state/run.ts`.

## Loading and memory

The interface appears first. The editor, the windows, the compiler, the formatter and ZIP support are separate files that load when needed. The compiler and the formatter run in workers that close when idle. A build is about 24 MB, mostly TypeScript, but a session only downloads what it uses.

## Limits of the isolation

- An iframe does not guarantee its own thread. CodeLab stops long loops in pages by adding time checks to them, but heavy recursion, slow regular expressions or very large allocations can still make the tab unresponsive.
- Browsers offer no memory limit for user code.
- The network block covers requests governed by CSP. It is not a barrier against every channel, such as WebRTC. Sandboxed code has no access to CodeLab data that it could send.
- A page can write misleading messages to its own console.
- Tested in Chrome. Firefox and Safari have not been verified.

## Limits of the language support

- Imports work between local `.js`, `.ts` and `.json` files. npm packages are not supported.
- Scripts cannot have circular imports. Web pages can.
- `import()` needs a plain string.
- Scripts run as modules, so strict mode is always on.
- In pages, `alert`, `confirm` and `prompt` print to the console, and `localStorage` lasts until the page reloads.

## Storage

Projects and your own snippets live in this browser's IndexedDB. They are not synced, and clearing the site's data deletes them. Export a project as a ZIP to keep a copy.

An exported ZIP holds the plain files plus `.codelab.json`, which records the name, mode, file order and entry file. ZIPs from other tools can be imported too. Files CodeLab cannot open are left out and counted, and an import always creates a new project. Permission to use the network is never exported.

Limits: 1 MB per file, 10 MB and 200 files per project.

## Why TypeScript 5.9

TypeScript 7 is a native program without a stable compiler API for browsers. Version 5.9.3 is the one Monaco includes, so the editor and Run always report the same errors.

## Adding templates and snippets

- **Template:** add a folder with real files to `templates/` and an entry to `src/core/templates/names.ts`.
- **Snippet:** add an entry to `src/core/snippets/builtin.ts`.

The unit tests build every template and compile every built-in script snippet. The browser tests also run every template.
