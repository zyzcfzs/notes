# Folio — Markdown Notepad

Folio is a browser-based notebook for Markdown, code and short equations. It runs as three static files with no package manager, build step, remote fonts, analytics, server code or external libraries.

## Start writing

Extract the ZIP and keep the files together. Open `index.html` in a modern browser to try the app. The extracted files also work offline. For consistent storage and clipboard behavior, use HTTPS or a local web server. If Python 3 is available, run this optional command in the extracted folder.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open [http://127.0.0.1:8000/](http://127.0.0.1:8000/) and use that same address on future visits. The hosted version needs a connection to load. It has no service worker or guaranteed offline reload.

- Open the notes drawer with the panel icon. Search titles and Markdown source, then choose a result. Enter opens the first match.
- The five starter notes are editable examples. Delete any you do not want. An intentionally emptied notebook stays empty.
- **New note** starts in **Edit** with the title focused. Press Enter to move into the body. Choose **Read** to render the note. Selecting a saved note or reloading opens it in **Read**.
- Select text or place the caret in the editor to use the toolbar. On wide screens with a mouse it follows the caret. On touch devices and small screens it stays above the text area. Swipe the toolbar sideways to see all controls.
- Choose a style with no selection to insert a placeholder. Line tools affect whole lines. The link tool selects the URL to replace. The fenced code tool inserts an unlabelled fence. Type a language after the opening fence to enable highlighting.
- Check task boxes in Read mode to update their Markdown. The save indicator shows progress. Edits autosave after a 350 ms pause. **Note actions** also offers **Save now**, duplication, Markdown download and confirmed deletion. The Markdown download prepends the title as a level-one heading.
- Pin frequently used notes with the pin icon or the narrow-screen note menu. Within each group the most recently edited notes appear first.
- Appearance follows `prefers-color-scheme` until you choose the moon or sun button. The browser remembers your choice if storage is available.

## Storage, privacy and recovery

The app stores the notebook as plain JSON in `localStorage` under `folio.notebook.v1`. It stores the last note ID and theme separately under `folio.selected` and `folio.theme`. Notes stay in this browser profile at this origin. Changing the protocol, hostname, port, browser or device can show a different notebook. Storage on `file:` URLs varies by browser.

**Keep a private backup.** Clearing site data, losing a browser profile or closing the last private browsing session can remove notes. There is no account, cloud sync or encryption. Anyone with access to the profile and scripts running on the same origin may be able to read stored notes. Different project paths on one GitHub Pages origin share storage. Use a dedicated origin for isolation. Note titles can also appear in tab titles and browsing history.

Folio does not send notes to a server. Remote images are never embedded from Markdown. Opening an external link contacts its destination. Downloads and copied text leave the app's storage and should be treated as private.

1. Choose **Backup & restore** in the drawer, then **Download JSON backup**. The file includes all current in-memory notes, titles, IDs, pins and timestamps, including edits that have not yet saved. Theme and open-note preferences stay on this device.
2. On the destination choose **Restore from JSON**. Select a Folio version 1 backup up to 20 MiB. The app validates the file and previews note counts before any changes. Actual browser storage limits can be smaller.
3. **Merge** skips matching IDs with identical titles, bodies and pin states. If the same ID has different content, both copies survive under distinct IDs. **Replace all notes** requires another confirmation and removes the existing notebook, even if the incoming notebook is empty. Export your existing notes first.

If storage is blocked or full, keep the tab open and export immediately. Free space or allow site storage, then use **Save now**. If a restore cannot be saved, Folio rolls back to the previous notebook. If stored JSON is unreadable, download the original data from the backup dialog before replacing it with a known-good file. Automatic writes are suspended while the data is unreadable.

Use one editing tab at a time. Folio checks for changes from other tabs before saving. If a conflict warning appears, export this tab, reload to see the other copy, then merge your export. There is no live collaboration or automatic reconciliation of simultaneous writes.

[MDN’s localStorage reference](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage) describes browser storage behavior.

## Keyboard shortcuts

Use Command on macOS in place of Ctrl. Some browsers and operating systems reserve shortcuts. The on-screen controls offer the same editing actions.

| Keys | Action |
| --- | --- |
| Alt + N | New note |
| / | Search outside text fields |
| ? | Show shortcuts outside text fields |
| Ctrl + Enter | Toggle Read and Edit |
| Ctrl + S | Save now |
| Ctrl + B or Ctrl + I | Bold or italic |
| Ctrl + Shift + X | Strikethrough |
| Ctrl + K | Insert a link |
| Ctrl + backtick | Inline code |
| Alt + F10 | Focus toolbar from the editor |
| Left / Right | Move between focused toolbar controls |
| Escape | Dismiss a dialog, menu or mobile drawer, or leave the active field |

## Markdown scope

The custom parser uses GitHub-inspired typography and spacing. It implements a practical subset of Markdown and adds highlight and math syntax. For example, paste the following into a note.

````markdown
## Field notes

**Bold**, *italic*, ~~removed~~, ==highlighted== and `inline code`.

- [x] Pick a date
- [ ] [Read the guide](https://example.org)

> A quote can span several lines.
> Prefix each line with a greater-than sign.

```javascript
const double = n => n * 2;
```
````

Supported blocks include ATX headings from one to six hash marks, paragraphs, two-space hard breaks, horizontal rules, quotes, ordered and unordered lists, indented sublists, tasks, simple pipe tables and backtick or tilde fences. The toolbar offers heading levels 1–3. Type additional levels directly. Links allow HTTP, HTTPS and mailto. Plain web URLs are linked automatically.

Code blocks display the language label and a **Copy** button. Basic coloring recognizes selected keywords, quoted strings, numbers, comments and calls in common languages such as JavaScript, TypeScript, Python, Ruby, shell, SQL, JSON, C, C++, Java, Go and Rust. Unknown languages appear as plain text. Highlighting is heuristic. Clipboard restrictions may require a manual copy.

Raw HTML is escaped. The parser does not implement the full CommonMark or GitHub Flavored Markdown specifications. It omits embedded images, HTML execution, reference links, footnotes, table alignment, escaped pipes in tables and complex multi-paragraph list items. Keep paired inline delimiters on one line. Deep nesting, mixed delimiters and ambiguous punctuation may be interpreted differently by other tools.

## Math syntax

Folio converts a small TeX-like grammar to native MathML in JavaScript. Use a modern browser with MathML support. Layout and glyphs can vary by platform. No external renderer or math font is downloaded.

```text
Inline energy $E=mc^2$ and a sequence $a_{n+1}$.

$$
x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}
$$

$$\sum_{i=1}^{n} i = \frac{n(n+1)}{2}$$
```

- Keep inline dollar signs next to the expression and on one line. Escape a literal dollar sign with `\$`. Put a display formula on a line of its own or put the two `$$` delimiters on separate lines.
- Use `^` and `_` for scripts. Group more than one character with braces. Fractions and square roots require braced arguments, as in `\frac{1}{2}` and `\sqrt{x}`.
- Common symbols include `\alpha`, `\beta`, `\pi`, `\theta`, `\Delta`, `\infty`, `\times`, `\cdot`, `\pm`, `\leq`, `\neq`, `\approx` and `\to`. Other examples include `\sin`, `\cos`, `\log`, `\lim`, `\int`, `\sum`, `\prod`, simple `\text{words}` and `\quad`. See the symbol tables in `Formula` for the full list.
- There are no macros, environments, matrices, alignment, equation numbering, indexed roots or calculations. Unknown commands, unbalanced braces and expressions over 4,096 code units or the parser depth guard fall back to visible source. Other unsupported forms may render literally. Use a fenced code block to preserve arbitrary TeX.

## Deploy to GitHub Pages

1. Create a repository with GitHub Pages available. Commit `index.html`, `styles.css` and `app.js` together at the root of the `main` branch. You can include this README. Keep personal backups and exported notes out of the repository.
2. In the repository, open **Settings**, then **Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch** as the source. Select **main** and **/(root)**, then **Save**.
4. Open the published address shown in Pages settings. Make a test note and refresh. To transfer existing notes from a different address, use JSON backup and restore.

The page uses relative paths and works under a repository subdirectory. Publishing the app can make its files and built-in examples public. Each visitor gets their own browser-local notebook. See [GitHub’s publishing-source instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Project layout

- `index.html` contains the accessible app shell, note drawer, editing and reading views, dialogs and inline artwork.
- `styles.css` defines mobile-first layouts, both color themes, Markdown presentation, syntax colors and toolbar positioning.
- `app.js` contains separate formula, syntax highlighting, Markdown and storage modules, followed by UI state, editing operations and event bindings. A single deferred classic script supports direct file opening.
- `README.md` contains this guide.

