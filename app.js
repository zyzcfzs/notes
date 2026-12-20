/* Folio. All code runs in the browser. The parser modules have no DOM dependencies. */
(() => {
  "use strict";

  const escapeHTML = text => String(text).replace(/[&<>"']/g, ch => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  })[ch]);

  // Math · read a small TeX-like grammar and emit native, accessible MathML.
  const Formula = (() => {
    const symbols = {
      alpha:"α", beta:"β", gamma:"γ", delta:"δ", epsilon:"ϵ", varepsilon:"ε", zeta:"ζ",
      eta:"η", theta:"θ", iota:"ι", kappa:"κ", lambda:"λ", mu:"μ", nu:"ν", xi:"ξ",
      omicron:"ο", pi:"π", rho:"ρ", sigma:"σ", tau:"τ", upsilon:"υ", phi:"ϕ", varphi:"φ",
      chi:"χ", psi:"ψ", omega:"ω", Gamma:"Γ", Delta:"Δ", Theta:"Θ", Lambda:"Λ", Xi:"Ξ",
      Pi:"Π", Sigma:"Σ", Upsilon:"Υ", Phi:"Φ", Psi:"Ψ", Omega:"Ω", infty:"∞", partial:"∂", nabla:"∇"
    };
    const operators = {
      pm:"±",mp:"∓",times:"×",div:"÷",cdot:"⋅",le:"≤",leq:"≤",ge:"≥",geq:"≥",ne:"≠",neq:"≠",
      approx:"≈",equiv:"≡",propto:"∝",to:"→",rightarrow:"→",leftarrow:"←",Rightarrow:"⇒",
      Leftrightarrow:"⇔",sum:"∑",prod:"∏",int:"∫",oint:"∮",in:"∈",notin:"∉",subset:"⊂",
      subseteq:"⊆",cup:"∪",cap:"∩",forall:"∀",exists:"∃",ldots:"…",cdots:"⋯",dots:"…",angle:"∠"
    };
    const functions = new Set("sin cos tan cot sec csc arcsin arccos arctan sinh cosh tanh log ln exp lim max min det".split(" "));

    function render(source, block = false) {
      const wrap = html => block ? `<div class="equation">${html}</div>` : `<span class="math-inline">${html}</span>`;
      const fail = () => { throw new SyntaxError("Unsupported math"); };
      let i = 0;
      function spaces() { while (/\s/.test(source.charAt(i))) i++; }
      function group(depth) {
        if (depth > 32) fail();
        spaces();
        if (source[i] !== "{") fail();
        i++;
        const value = row(depth + 1);
        if (source[i++] !== "}") fail();
        return value;
      }
      function atom(depth, script = false) {
        if (depth > 32) fail();
        spaces();
        if (source[i] === "{") return group(depth);
        const c = source[i++];
        if (!c || /[}^_]/.test(c)) fail();
        if (c === "\\") {
          const command = /^[a-zA-Z]+/.exec(source.slice(i))?.[0];
          if (!command) {
            const literal = source[i++];
            if (literal && ",;: ".includes(literal)) return '<mspace width="0.3em"/>';
            if (literal && "{}%#$|_".includes(literal)) return `<mo>${escapeHTML(literal)}</mo>`;
            fail();
          }
          i += command.length;
          if (Object.hasOwn(symbols,command)) return `<mi>${symbols[command]}</mi>`;
          if (Object.hasOwn(operators,command)) return `<mo>${operators[command]}</mo>`;
          if (functions.has(command)) return `<mi mathvariant="normal">${command}</mi>`;
          switch (command) {
            case "frac": return `<mfrac>${group(depth)}${group(depth)}</mfrac>`;
            case "sqrt": return `<msqrt>${group(depth)}</msqrt>`;
            case "left": case "right": return atom(depth + 1);
            case "quad": return '<mspace width="1em"/>';
            case "text": {
              spaces();
              const match = /^\{([^{}]*)\}/.exec(source.slice(i));
              if (!match) fail();
              i += match[0].length;
              return `<mtext>${escapeHTML(match[1])}</mtext>`;
            }
            default: fail();
          }
        }
        if (/[0-9]/.test(c)) {
          const rest = script ? "" : /^\d*(?:\.\d+)?/.exec(source.slice(i))[0];
          i += rest.length;
          return `<mn>${c + rest}</mn>`;
        }
        if (/\p{L}/u.test(c)) return `<mi>${c}</mi>`;
        return `<mo>${escapeHTML(c === "-" ? "−" : c)}</mo>`;
      }
      function row(depth) {
        const parts = [];
        spaces();
        while (i < source.length && source[i] !== "}") {
          const base = atom(depth);
          let sub, sup;
          spaces();
          while (source[i] === "^" || source[i] === "_") {
            if (source[i++] === "^") {
              if (sup) fail();
              sup = atom(depth, true);
            } else {
              if (sub) fail();
              sub = atom(depth, true);
            }
            spaces();
          }
          if (sup && sub) parts.push(`<msubsup>${base}${sub}${sup}</msubsup>`);
          else if (sup) parts.push(`<msup>${base}${sup}</msup>`);
          else if (sub) parts.push(`<msub>${base}${sub}</msub>`);
          else parts.push(base);
        }
        return `<mrow>${parts.join("")}</mrow>`;
      }
      try {
        if (source.length > 4096 || !source.trim()) fail();
        const result = row(0);
        if (i !== source.length) fail();
        return wrap(`<math xmlns="http://www.w3.org/1998/Math/MathML" display="${block ? "block" : "inline"}" aria-label="${escapeHTML(source)}">${result}</math>`);
      } catch {
        const fence = block ? "$$" : "$";
        return wrap(`<span class="math-fallback" title="Unsupported or incomplete formula">${escapeHTML(fence + source + fence)}</span>`);
      }
    }
    return {render};
  })();

  // Code · classify raw tokens once. Never tokenize HTML or run a user's code.
  const Syntax = (() => {
    const names = {js:"JavaScript",javascript:"JavaScript",ts:"TypeScript",typescript:"TypeScript",jsx:"JSX",
      py:"Python",python:"Python",ruby:"Ruby",rb:"Ruby",json:"JSON",sh:"Shell",bash:"Bash",shell:"Shell",
      sql:"SQL",css:"CSS",html:"HTML",xml:"XML",java:"Java",c:"C","c++":"C++",cpp:"C++",go:"Go",rust:"Rust"};
    const keywords = new Set(("const let var function export import from as return if else for in of while new class async await " +
      "try catch finally throw this extends yield break continue switch case default type interface public private static void " +
      "int float double boolean bool string def elif lambda raise with or and not pass print except is None True False true false null " +
      "undefined self do end then fi echo fn pub use package func struct match mut impl select distinct where order group by join " +
      "insert into update delete values set create table having count desc asc limit on offset outer inner left right").toLowerCase().split(" "));
    function highlight(raw, language) {
      if (!Object.hasOwn(names,language)) return escapeHTML(raw);
      const hash = /^(py|python|rb|ruby|sh|bash|shell)$/.test(language);
      const comment = hash ? "#[^\\n]*" : language === "sql" ? "--[^\\n]*" : "\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/";
      const quotes = /"(?:\\[^\n]|[^"\\\n])*"|'(?:\\[^\n]|[^'\\\n])*'|`(?:\\[^\n]|[^`\\\n])*`/;
      const token = new RegExp(`(${comment})|(${quotes.source})|(\\b\\d+(?:\\.\\d+)?\\b)|([a-zA-Z_$][\\w$]*)`, "g");
      let html = "", last = 0;
      for (const m of raw.matchAll(token)) {
        html += escapeHTML(raw.slice(last, m.index));
        last = m.index + m[0].length;
        const style = m[1] ? "cm" : m[2] ? "lit" : m[3] ? "num" :
          keywords.has(m[4].toLowerCase()) ? "kw" : /^\s*\(/.test(raw.slice(last, last + 32)) ? "fn" : "";
        const word = escapeHTML(m[0]);
        html += style ? `<span class="${style}">${word}</span>` : word;
      }
      return html + escapeHTML(raw.slice(last));
    }
    function block(raw, tag) {
      const lang = tag.toLowerCase();
      const label = Object.hasOwn(names,lang) ? names[lang] : (tag || "Plain text");
      return `<div class="code"><div class="code-bar"><span>${escapeHTML(label)}</span>` +
        '<button class="copy-code" aria-label="Copy code"><span data-icon="copy"></span>Copy</button></div>' +
        `<pre tabindex="0"><code>${highlight(raw,lang)}</code></pre></div>`;
    }
    return {block};
  })();

  const Markdown = (() => {
    function safeLink(value) {
      if (!/^(?:https?:\/\/|mailto:)/i.test(value) || /[\s\\\u0000-\u001f]/.test(value)) return false;
      try { return ["https:","http:","mailto:"].includes(new URL(value).protocol); }
      catch { return false; }
    }

    // All literal text, destinations and code are escaped at the point of output.
    function inline(text, depth = 0, allowLink = true) {
      if (depth > 10) return escapeHTML(text);
      const tags = {"**":"strong", "__":"strong", "~~":"del", "==":"mark", "*":"em", "_":"em"};
      const markers = /\\[\\`*_{}\[\]()#+.!$~>=|?-]|`+|\$|\[|https?:\/\/|~~|==|\*{1,3}|_{1,3}/g;
      let result = "", last = 0, m;
      while ((m = markers.exec(text))) {
        result += escapeHTML(text.slice(last, m.index));
        const start = markers.lastIndex;
        const mark = m[0];
        let out = escapeHTML(mark);
        if (mark[0] === "\\") {
          out = escapeHTML(mark[1]);
        } else if (mark[0] === "`") {
          const end = text.indexOf(mark,start);
          if (end >= start) {
            const code = text.slice(start,end).replace(/^ (.*) $/, "$1");
            out = `<code>${escapeHTML(code)}</code>`;
            markers.lastIndex = end + mark.length;
          }
        } else if (mark === "$") {
          let end = text.indexOf("$",start);
          while (end > start && text[end-1] === "\\") end = text.indexOf("$",end + 1);
          if (end > start && !/\s/.test(text[start]) && !/\s/.test(text[end-1])) {
            out = Formula.render(text.slice(start,end));
            markers.lastIndex = end + 1;
          }
        } else if (mark === "[" && allowLink) {
          const link = /^([^\]\n[]+)\]\(([^()\s]*(?:\([^()\s]*\)[^()\s]*)*)\)/.exec(text.slice(start));
          if (link) {
            out = safeLink(link[2]) ? `<a href="${escapeHTML(link[2])}" target="_blank" rel="noopener noreferrer">${inline(link[1],depth+1,false)}</a>` :
              escapeHTML("[" + link[0]);
            markers.lastIndex += link[0].length;
          }
        } else if (mark.startsWith("http") && allowLink) {
          const address = /^[^\s<>"'`*]+/.exec(text.slice(start))?.[0].replace(/[.,;:!?)\]]+$/,"");
          if (address && safeLink(mark + address)) {
            const url = escapeHTML(mark + address);
            out = `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`;
            markers.lastIndex += address.length;
          }
        } else if ((tags[mark] || mark.length === 3) && !/\s/.test(text[start] || " ")) {
          const end = text.indexOf(mark,start);
          const insideWord = mark[0] === "_" && /\w/.test(text[m.index-1] || "");
          if (!insideWord && end > start && !/\s/.test(text[end-1])) {
            const inside = inline(text.slice(start,end),depth+1,allowLink);
            const tag = tags[mark];
            out = tag ? `<${tag}>${inside}</${tag}>` : `<strong><em>${inside}</em></strong>`;
            markers.lastIndex = end + mark.length;
          }
        }
        result += out;
        last = markers.lastIndex;
      }
      return result + escapeHTML(text.slice(last));
    }

    const heading = /^ {0,3}(#{1,6})\s+(.+)$/;
    const fence = /^ {0,3}(`{3,}|~{3,})\s*(.*)$/;
    const item = /^(\s*)([-+*]|\d+[.)])\s+(.*)$/;
    const rule = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
    const cells = str => str.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim());
    const tableStart = (a,b) => a.includes("|") && b?.includes("|") && cells(b).every(c => /^:?-{3,}:?$/.test(c));
    const startsBlock = line => heading.test(line) || fence.test(line) || item.test(line) || rule.test(line) || /^\s*(?:>|\$\$)/.test(line);

    function render(source, depth = 0, baseLine = 0) {
      if (depth > 10) return `<p>${escapeHTML(source)}</p>`;
      const lines = source.replace(/\r\n?/g,"\n").split("\n");
      const html = [];
      let i = 0;
      function list(indent, ordered, level) {
        const type = ordered ? "ol" : "ul";
        let output = `<${type}>`;
        while (i < lines.length) {
          const m = item.exec(lines[i]);
          if (!m || m[1].length !== indent || ordered !== /^\d/.test(m[2])) break;
          const task = /^\[([ xX])\]\s+(.*)$/.exec(m[3]);
          if (task) {
            const checked = task[1] === " " ? "" : " checked";
            output += `<li class="task"><input type="checkbox" data-line="${baseLine+i}" aria-label="${escapeHTML(task[2])}"${checked}>${inline(task[2])}`;
          } else output += `<li>${inline(m[3])}`;
          i++;
          while (i < lines.length && level < 10) {
            const next = item.exec(lines[i]);
            if (!next || next[1].length <= indent) break;
            output += list(next[1].length,/^\d/.test(next[2]),level+1);
          }
          output += "</li>";
        }
        return output + `</${type}>`;
      }
      while (i < lines.length) {
        const line = lines[i];
        const block = fence.exec(line);
        const h = heading.exec(line);
        const bullet = item.exec(line);
        if (!line.trim()) { i++; continue; }
        if (block) {
          const close = new RegExp("^ {0,3}" + block[1][0] + "{" + block[1].length + ",}\\s*$");
          const start = ++i;
          while (i < lines.length && !close.test(lines[i])) i++;
          html.push(Syntax.block(lines.slice(start,i).join("\n"),block[2].split(/\s/)[0]));
          i++;
        } else if (line.trimStart().startsWith("$$")) {
          const first = line.trimStart().slice(2);
          if (first.trimEnd().endsWith("$$")) {
            html.push(Formula.render(first.trimEnd().slice(0,-2).trim(),true));
            i++;
          } else {
            const start = i++;
            while (i < lines.length && !lines[i].trimEnd().endsWith("$$")) i++;
            if (i === lines.length) html.push(`<p class="math-fallback">${escapeHTML(lines.slice(start).join("\n"))}</p>`);
            else {
              const body = [first,...lines.slice(start+1,i),lines[i].trimEnd().slice(0,-2)];
              html.push(Formula.render(body.join("\n").trim(),true));
              i++;
            }
          }
        } else if (h) {
          const tag = "h" + h[1].length;
          html.push(`<${tag}>${inline(h[2])}</${tag}>`);
          i++;
        } else if (rule.test(line)) {
          html.push("<hr>");
          i++;
        } else if (/^\s*>/.test(line)) {
          const start = i;
          const body = [];
          while (i < lines.length && /^\s*>/.test(lines[i])) body.push(lines[i++].replace(/^\s*> ?/,""));
          html.push("<blockquote>" + render(body.join("\n"), depth+1, baseLine+start) + "</blockquote>");
        } else if (bullet) {
          html.push(list(bullet[1].length,/^\d/.test(bullet[2]),0));
        } else if (tableStart(line,lines[i+1])) {
          const row = (data,tag) => "<tr>" + cells(data).map(value => `<${tag}>${inline(value)}</${tag}>`).join("") + "</tr>";
          let table = '<div class="table-scroll"><table><thead>' + row(line,"th") + "</thead><tbody>";
          i += 2;
          while (i < lines.length && lines[i].includes("|") && !startsBlock(lines[i])) table += row(lines[i++],"td");
          html.push(table + "</tbody></table></div>");
        } else {
          const paragraph = [];
          do {
            const raw = lines[i++];
            paragraph.push(inline(raw.trim()) + (/  $/.test(raw) ? "<br>" : " "));
          } while (i < lines.length && lines[i].trim() && !startsBlock(lines[i]) && !tableStart(lines[i], lines[i+1]));
          html.push("<p>" + paragraph.join("").trimEnd() + "</p>");
        }
      }
      return html.join("\n");
    }
    return {render};
  })();

  // Built-in starter notes. Once initialized, an empty notebook stays empty.
  function starterNotes() {
    const samples = [
      ["welcome", "Welcome to Folio", true, `Your personal **Markdown notepad**. Capture ideas, write code, and keep your notes organized. Everything is saved locally in your browser.

## Getting started

- [x] Open your first note
- [ ] Switch to **Edit** mode and try writing something
- [ ] Select text to reveal the formatting toolbar
- [ ] Create a note with the **+ New note** button

## Markdown in action

Write in **bold**, *italics*, or ~~strikethrough~~. Add ==highlights== and \`inline code\`, too.

\`\`\`javascript
function greet(name) {
  return \`Hello, \$\{name}! Welcome to Folio.\`;
}

greet("World");
\`\`\`

## A little math

Use inline formulas like $E = mc^2$ or give an equation its own line.

$$
x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}
$$

> **Tip** — Open **Backup & restore** in the notes drawer to take a copy of your notebook with you.`],
      ["guide", "Markdown cheat sheet", true, `A quick reference for formatting your notes. Switch to **Edit** to compare each example with its source.

## Text styles

| Markdown | Result |
| --- | --- |
| \`**bold**\` | **bold** |
| \`*italic*\` | *italic* |
| \`~~removed~~\` | ~~removed~~ |
| \`==important==\` | ==important== |
| \`[Link](https://example.org)\` | [Link](https://example.org) |

Use one to six hash marks followed by a space for headings. Leave an empty line between paragraphs.

## Lists and quotes

1. Make a plan
2. Take the first step
   - Pick a time
   - Pack a bag

> Start with a greater-than sign to make a quote.

## Code

Wrap a word in backticks for \`inline code\`. Put three backticks on their own lines around a block. Name the language after the first three.

\`\`\`python
def square(n):
    return n ** 2
\`\`\`

## Math

Wrap a formula in single dollar signs for inline math, like $a_1^2 + b_1^2$. Use double dollar signs on separate lines to center it.

$$
\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}
$$

Try \`\\sqrt{x}\`, \`\\frac{a}{b}\`, \`\\pi\` or \`\\theta\`. Unsupported commands stay visible as text.`],
      ["ideas", "Project ideas", false, `Small projects for a rainy weekend.

## Pocket field guide

Collect ten plants from a single neighborhood walk. Sketch each leaf and add the street where it was found.

## One sound a day

Record a few seconds of everyday life. At the end of the month, stitch the clips together in order.

## A map of good seats

Mark the sunniest benches, quietest library desks, and cafés with window seats on one map.`],
      ["books", "Reading list", false, `Books to read this season.

## Fiction

- [ ] **A Wizard of Earthsea** — Ursula K. Le Guin
- [ ] **The Summer Book** — Tove Jansson
- [ ] **Piranesi** — Susanna Clarke

## Nonfiction

- [ ] **The Creative Act** — Rick Rubin
- [ ] **Braiding Sweetgrass** — Robin Wall Kimmerer`],
      ["meeting", "Meeting notes", false, `A simple template for the next team sync.

## Agenda

1. What changed since last week?
2. What needs a decision?
3. Who owns the next step?

## Decisions

| Topic | Decision | Owner |
| --- | --- | --- |
| Launch date | | |
| Feedback | | |

## Follow-up

- [ ] Share notes
- [ ] Set a date for the next check-in`]
    ];
    const now = Date.now();
    return samples.map(([id,title,pinned,body]) => ({id,title,pinned,body,created:now,updated:now}));
  }

  // Strict JSON contract shared by persistence and file import.
  const Notebook = (() => {
    const key = "folio.notebook.v1";
    const maxBytes = 20 * 1024 * 1024;
    const id = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
    function serialize(notes,pretty = false) {
      return JSON.stringify({app:"Folio",version:1,notes}, null, pretty ? 2 : 0);
    }
    function parse(raw) {
      const data = JSON.parse(raw);
      if (data?.app !== "Folio" || data.version !== 1 || !Array.isArray(data.notes)) throw new Error("Unknown backup format");
      const seen = new Set();
      const dateOK = n => Number.isSafeInteger(n) && n >= 0 && n <= 8640000000000000;
      return data.notes.map(note => {
        if (!note || typeof note.id !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(note.id) ||
            seen.has(note.id) || typeof note.title !== "string" || /[\r\n]/.test(note.title) ||
            typeof note.body !== "string" || typeof note.pinned !== "boolean" ||
            !dateOK(note.created) || !dateOK(note.updated)) throw new Error("Invalid note");
        seen.add(note.id);
        const {id,title,body,pinned,created,updated} = note;
        return {id,title,body:body.replace(/\r\n?/g,"\n"),pinned,created,updated};
      });
    }
    function merge(existing,incoming) {
      const found = new Map(existing.map(n => [n.id,n]));
      const result = existing.slice();
      for (let n of incoming) {
        const previous = found.get(n.id);
        if (previous && previous.title === n.title && previous.body === n.body && previous.pinned === n.pinned) continue;
        if (previous) n = {...n, id:id()};
        result.push(n);
        found.set(n.id,n);
      }
      return result;
    }
    function create(title = "",body = "") {
      const time = Date.now();
      return {id:id(),title,body,pinned:false,created:time,updated:time};
    }
    return {key,maxBytes,serialize,parse,merge,create};
  })();

  // Compact line icons. All paths are static application assets.
  const paths = {
    panel:"M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM9 3v18",
    plus:"M5 12h14M12 5v14", x:"m6 6 12 12M18 6 6 18",
    search:"M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Zm-2.2 5.3L21 21",
    note:"M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 12h8m-8 4h6",
    database:"M20.5 5.4c0 4.5-17 4.5-17 0s17-4.5 17 0ZM3.5 5.4v13.2c0 4.5 17 4.5 17 0V5.4M3.5 12c0 4.5 17 4.5 17 0",
    keyboard:"M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm2 4h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M6 12h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M8 15.5h8",
    checkCircle:"M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0Zm-14 0 3 3 6-6",
    book:"M12 6c-3-2-7-2.5-10-1v14c3-1.5 7-1 10 1 3-2 7-2.5 10-1V5c-3-1.5-7-1-10 1Zm0 0v14",
    pen:"m15 5 4 4M4 15 16.5 2.5a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L9 20l-6 1z",
    moon:"M20.8 14a9.5 9.5 0 1 1-10.7-11 8 8 0 0 0 10.7 11Z",
    sun:"M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
    pin:"m14 3 7 7-3 1-4 4-.3 4.5L4.5 10.3 9 10l4-4zM9 15l-6 6",
    more:"M4 12h.01M12 12h.01M20 12h.01",
    trash:"M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15m-9 4v7m4-7v7",
    calendar:"M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7.5 3v4m9-4v4M3 10h18",
    clock:"M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM12 6.5V12l3.5 2",
    download:"M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
    upload:"M12 15V3M7 8l5-5 5 5M4 15v5h16v-5",
    copy:"M10 9h9a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2ZM15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v9a1 1 0 0 0 1 1h.5",
    save:"M3 4a1 1 0 0 1 1-1h12l5 5v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1ZM7 21v-8h10v8M7 3v5h9V3",
    alert:"M12 3 2 21h20zM12 9v5m0 3v.1",
    bold:"M6 12h8a4 4 0 0 0 0-8H6v16h9a4 4 0 0 0 0-8Z",
    italic:"M10 4h10M4 20h10M15 4 9 20",
    strike:"M17 7C16 2 6 3 6 8c0 2 2 3 5 4m6 3c1 6-10 7-11 2M3 12h18",
    highlight:"M5 13 15 3a1 1 0 0 1 1 0l5 5a1 1 0 0 1 0 1L11 19ZM3 18l4-3 2 2-3 4H3zM11 21h10",
    code:"m7 6-6 6 6 6m10-12 6 6-6 6M14 3l-4 18",
    blockCode:"M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm6 6-3 3 3 3m4-6 3 3-3 3",
    quote:"M5 6h5v7l-3 5H4l3-5H4V6Zm10 0h5v7l-3 5h-3l3-5h-3V6Z",
    list:"M8 5h13M8 12h13M8 19h13M3 5h.6M3 12h.6M3 19h.6",
    ordered:"M9 6h12M9 12h12M9 18h12M3 4l1-1v6M2.5 15c0-2 3.5-2 3.5 0 0 1-3.5 4-3.5 5H6",
    task:"m2 6 2 2 3-4M10 6h11m-19 6 2 2 3-4m3 2h11M2 18l2 2 3-4m3 2h11",
    link:"M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m3 6a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2",
    sigma:"M19 7V4H5l8 8-8 8h14v-3"
  };
  const $ = id => document.getElementById(id);
  const icon = name => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}" stroke-width="${name === "more" ? 3.5 : name === "bold" ? 2.6 : 1.8}"/></svg>`;
  function paintIcons(root) {
    root.querySelectorAll("[data-icon]").forEach(el => el.innerHTML = icon(el.dataset.icon));
  }
  const titleOf = note => note.title.trim() || "Untitled note";
  const label = (el,text) => { el.title = text; el.setAttribute("aria-label",text); };
  const editor = $("editor"), titleInput = $("titleInput"), toolbar = $("format");
  const desktop = matchMedia("(min-width: 900px)");
  const floating = matchMedia("(min-width: 820px) and (pointer: fine)");
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";
  let notes = [], current, editing = false, dirty = false, snapshot = null, issue = "";
  let saveTimer, messageTimer, explicitTheme, drawerOpener;

  function toast(text) {
    clearTimeout(messageTimer);
    $("toast").textContent = text;
    $("toast").hidden = false;
    messageTimer = setTimeout(() => $("toast").hidden = true, 2500);
  }

  // Preferences are optional. Notebook writes are checked separately and never fail silently.
  function preference(key, value) {
    try {
      if (value !== undefined) localStorage.setItem("folio." + key,value);
      return localStorage.getItem("folio." + key);
    } catch { return null; }
  }
  function setTheme() {
    const theme = explicitTheme || (dark.matches ? "dark" : "light");
    document.documentElement.dataset.theme = theme;
    $("theme").innerHTML = icon(theme === "dark" ? "sun" : "moon");
    label($("theme"), theme === "dark" ? "Switch to light mode" : "Switch to dark mode");
  }
  function status() {
    const errors = {
      corrupt:"Saved data is unreadable. It has been left untouched. Download it or restore a valid backup.",
      conflict:"Another tab changed your notes. Export this copy before reloading to see those changes.",
      quota:"Storage is full. Recent changes are only in this tab. Export a backup or free up space.",
      blocked:"Local storage is unavailable. Changes are only in this tab. Export a backup before leaving."
    };
    $("warning").hidden = !issue;
    $("warningText").textContent = errors[issue] || "";
    $("status").dataset.state = issue ? "error" : dirty ? "pending" : "saved";
    $("statusText").textContent = issue ? "Not saved" : dirty ? "Saving…" : "Saved locally";
    $("saveIcon").innerHTML = icon(issue ? "alert" : dirty ? "clock" : "checkCircle");
    label($("status"), $("statusText").textContent + " · Save now");
  }
  function persist(forceCorrupt = false) {
    clearTimeout(saveTimer);
    if (issue === "corrupt" && !forceCorrupt) return false;
    try {
      if (localStorage.getItem(Notebook.key) !== snapshot) {
        issue = "conflict";
        return false;
      }
      const next = Notebook.serialize(notes);
      localStorage.setItem(Notebook.key, next);
      snapshot = next;
      dirty = false;
      issue = "";
      return true;
    } catch (e) {
      issue = e.name === "QuotaExceededError" ? "quota" : "blocked";
      return false;
    } finally { status(); }
  }
  function loadNotes() {
    try { snapshot = localStorage.getItem(Notebook.key); }
    catch { issue = "blocked"; }
    if (snapshot === null) {
      notes = starterNotes();
      if (!issue) persist();
    } else {
      try { notes = Notebook.parse(snapshot); }
      catch { issue = "corrupt"; notes = []; }
    }
    status();
  }
  function queueSave() {
    dirty = true;
    clearTimeout(saveTimer);
    status();
    saveTimer = setTimeout(() => persist(), 350);
  }
  function flush() { if (dirty) persist(); }
  function saveNow() {
    if (persist()) toast("Saved locally");
    else toast("Couldn’t save. Download a backup to keep your edits.");
  }


  // Notebook navigation and reading view.
  function drawer(open, focus = false) {
    const modal = open && !desktop.matches;
    $("app").classList.toggle("drawer-open",open);
    $("shade").hidden = !modal;
    $("workspace").inert = modal;
    $("expand").setAttribute("aria-expanded",String(open));
    $("collapse").innerHTML = icon(desktop.matches ? "panel" : "x");
    if (modal) {
      drawerOpener = document.activeElement;
      $("drawer").setAttribute("role","dialog");
      $("drawer").setAttribute("aria-modal","true");
      if (focus) $("collapse").focus();
    } else {
      $("drawer").removeAttribute("role");
      $("drawer").removeAttribute("aria-modal");
      if (!open && focus) (drawerOpener?.isConnected && $("workspace").contains(drawerOpener) ? drawerOpener : $("expand")).focus();
      drawerOpener = null;
    }
    positionTools();
  }
  function closeMobile() { if (!desktop.matches) drawer(false); }
  function excerpt(note) {
    return note.body.trim().split("\n",1)[0].replace(/^#+\s*/,"").replace(/[*_`~=>]/g,"").trim() || "Empty note";
  }
  function showNotes() {
    const query = $("search").value.toLocaleLowerCase().trim();
    const filtered = notes.filter(n => !query || n.title.toLocaleLowerCase().includes(query) || n.body.toLocaleLowerCase().includes(query));
    filtered.sort((a,b) => b.updated - a.updated);
    let html = "";
    for (const pinned of [true,false]) {
      const group = filtered.filter(n => n.pinned === pinned);
      if (!group.length) continue;
      html += `<section class="group"><h2 class="group-name">${pinned ? icon("pin") + "Pinned" : 'Notes <span class="count">' + group.length + '</span>'}</h2>`;
      for (const note of group) {
        html += `<button class="note" data-id="${note.id}" aria-current="${note === current}">${icon("note")}` +
          `<strong>${escapeHTML(titleOf(note))}</strong><small>${escapeHTML(excerpt(note).slice(0,120))}</small></button>`;
      }
      html += "</section>";
    }
    $("notes").innerHTML = html || `<p class="no-results">${query ? "No matching notes" : "Your notes will appear here"}</p>`;
  }
  function updateMeta() {
    const words = current.body.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)?.length || 0;
    const date = new Date(current.updated);
    $("date").dateTime = date.toISOString();
    $("date").textContent = date.toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"});
    $("date").title = "Last edited " + date.toLocaleString();
    $("words").textContent = words + (words === 1 ? " word" : " words");
    $("minutes").textContent = Math.max(1,Math.ceil(words / 220)) + " min read";
    document.title = titleOf(current) + " · Folio";
  }
  function updatePin() {
    $("pin").setAttribute("aria-pressed",String(current.pinned));
    $("pinLabel").textContent = current.pinned ? "Unpin note" : "Pin note";
    label($("pin"),$("pinLabel").textContent);
  }
  function view(edit, focusTitle = false) {
    if (!current) return;
    editing = edit;
    $("workspace").classList.toggle("editing",edit);
    $("edit").setAttribute("aria-pressed",String(edit));
    $("read").setAttribute("aria-pressed",String(!edit));
    $("title").hidden = $("preview").hidden = edit;
    titleInput.hidden = editor.hidden = !edit;
    toolbar.hidden = !edit || floating.matches;
    $("paper").scrollTop = 0;
    const decorated = !edit && current.id === "welcome" && current.title === "Welcome to Folio";
    $("plane").toggleAttribute("hidden",!decorated);
    $("heading").classList.toggle("decorated",decorated);
    if (edit) {
      titleInput.value = current.title;
      editor.value = current.body;
      editor.setSelectionRange(0,0);
      editor.scrollTop = 0;
      (focusTitle ? titleInput : editor).focus({preventScroll:true});
      positionTools();
    } else {
      flush();
      $("title").textContent = titleOf(current);
      if (current.body.trim()) {
        try { $("preview").innerHTML = Markdown.render(current.body); }
        catch { $("preview").textContent = current.body; toast("Showing the Markdown source for this note."); }
        paintIcons($("preview"));
      } else {
        $("preview").innerHTML = '<p class="empty-copy">This note is empty. Switch to Edit to start writing.</p>';
      }
    }
  }
  function openNote(note, edit = false) {
    flush();
    closeMenu();
    closeMobile();
    current = note;
    $("paper").hidden = !note;
    $("empty").hidden = !!note;
    for (const id of ["edit","read","pin","more"]) $(id).disabled = !note;
    if (note) {
      preference("selected",note.id);
      updateMeta();
      updatePin();
      view(edit,edit);
    } else {
      editing = false;
      $("workspace").classList.remove("editing");
      document.title = "Folio — Markdown Notepad";
    }
    showNotes();
    $("notes").querySelector('[aria-current="true"]')?.scrollIntoView({block:"nearest"});
  }
  function addNote(copy = false) {
    const note = copy && current ? Notebook.create(titleOf(current) + " (copy)",current.body) : Notebook.create();
    $("search").value = "";
    notes.unshift(note);
    dirty = true;
    openNote(note,true);
  }
  function change() {
    current.updated = Date.now();
    updateMeta();
    showNotes();
    queueSave();
  }
  function pin() {
    if (!current) return;
    current.pinned = !current.pinned;
    updatePin();
    showNotes();
    dirty = true;
    persist();
    toast(current.pinned ? "Note pinned" : "Note unpinned");
  }
  function closeMenu() {
    $("noteMenu").hidden = true;
    $("more").setAttribute("aria-expanded","false");
  }
  async function copyCode(button) {
    const code = button.closest(".code").querySelector("code");
    try {
      await navigator.clipboard.writeText(code.textContent);
    } catch {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(code);
      selection.removeAllRanges();
      selection.addRange(range);
      let copied = false;
      try { copied = document.execCommand("copy"); } catch { /* Keep the selection for manual copying. */ }
      if (!copied) { toast("Code selected. Use your device’s Copy command."); return; }
      selection.removeAllRanges();
    }
    button.innerHTML = icon("checkCircle") + "Copied";
    setTimeout(() => button.innerHTML = icon("copy") + "Copy",1600);
  }

  // Dialogs, downloads and a two-step restore.
  function dialog(title,content) {
    $("dialogTitle").textContent = title;
    $("dialogBody").innerHTML = content;
    if (!$("dialog").open) $("dialog").showModal();
    $("dialog").scrollTop = 0;
    $("close").focus();
  }
  function confirmAction(title, text, action, callback) {
    dialog(title, `<p>${escapeHTML(text)}</p><div class="dialog-actions"><button id="cancel">Cancel</button><button id="confirm" class="destructive">${action}</button></div>`);
    $("cancel").onclick = () => $("dialog").close();
    $("confirm").onclick = () => { $("dialog").close(); callback(); };
    $("cancel").focus();
  }
  function remove() {
    const note = current;
    confirmAction("Delete note?", `“${titleOf(note)}” will be permanently removed from this notebook.`,"Delete note", () => {
      notes = notes.filter(n => n.id !== note.id);
      dirty = true;
      $("search").value = "";
      openNote(notes.slice().sort((a,b) => b.updated - a.updated)[0]);
    });
  }
  function download(content,filename,type) {
    try {
      const url = URL.createObjectURL(new Blob([content],{type}));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url),60000);
    } catch { toast("Download failed. Check your browser’s download settings."); }
  }
  function exportJSON() {
    download(Notebook.serialize(notes,true), "folio-" + new Date().toISOString().slice(0,10) + ".json", "application/json");
  }
  function applyBackup(incoming, replace) {
    const previous = notes;
    const priorIssue = issue;
    const priorDirty = dirty;
    notes = replace ? incoming : Notebook.merge(notes,incoming);
    dirty = true;
    if (!persist(replace && priorIssue === "corrupt")) {
      notes = previous;
      dirty = priorDirty;
      if (priorIssue === "corrupt") issue = priorIssue;
      status();
      backupDialog("Restore failed. Your current notebook is unchanged. Check storage and try again.");
      return;
    }
    $("dialog").close();
    $("search").value = "";
    openNote(replace ? notes[0] : current || notes[0]);
    toast(replace ? "Notebook restored" : "Backup merged");
  }
  async function previewBackup(file) {
    if (!file) return;
    const input = $("file");
    if (file.size > Notebook.maxBytes) { backupDialog("Choose a JSON backup no larger than 20 MiB."); return; }
    let incoming;
    try {
      incoming = Notebook.parse((await file.text()).replace(/^\uFEFF/,""));
    } catch {
      if (input.isConnected && $("dialog").open) backupDialog("Invalid Folio backup. No notes were changed.");
      return;
    }
    if (!input.isConnected || !$("dialog").open) return;
    const merging = issue !== "corrupt";
    const total = Notebook.merge(notes,incoming).length;
    dialog("Restore backup", `<p>${escapeHTML(file.name)} contains <strong>${incoming.length}</strong> note(s). Your notebook has <strong>${notes.length}</strong>.</p>` +
      (merging ? `<button id="merge" class="option">${icon("plus")}Merge into notebook (${total} total)</button>
      <p class="hint">Merge keeps local notes, skips identical entries with the same ID, and keeps both versions of conflicts.</p>` : "") +
      `<button id="replace" class="option danger-text">${icon("upload")}Replace all notes…</button>
      <button id="back">Back</button>`);
    if (merging) $("merge").onclick = () => applyBackup(incoming,false);
    $("replace").onclick = () => confirmAction("Replace all notes?",
      `This will replace all local data, including unsaved edits, with ${incoming.length} note(s) from the backup. This cannot be undone.`,
      "Replace all", () => applyBackup(incoming,true));
    $("back").onclick = () => backupDialog();
  }
  function backupDialog(error = "") {
    dialog("Backup & restore", `<p>Notes are stored in this browser. Download a JSON file to keep a copy or move to another device.</p>
      ${error ? `<p role="alert" class="danger-text">${escapeHTML(error)}</p>` : ""}
      ${issue === "corrupt" ? `<button id="raw" class="option">${icon("download")}Download unreadable data</button>` : ""}
      <button id="export" class="option">${icon("download")}Download JSON backup (${notes.length})</button>
      <button id="import" class="option">${icon("upload")}Restore from JSON</button>
      <input type="file" id="file" accept="application/json,.json" hidden>
      <p class="hint">Backups include titles, contents, pins and dates. Keep the file private. You can review it before restoring.</p>`);
    $("export").onclick = exportJSON;
    if ($("raw")) $("raw").onclick = () => download(snapshot,"folio-recovery.txt","text/plain");
    $("import").onclick = () => $("file").click();
    $("file").onchange = e => previewBackup(e.target.files[0]);
  }
  function shortcuts() {
    const bindings = [
      ["New note","Alt","N"],["Search notes","/"],["Switch Read / Edit",shortcut,"Enter"],
      ["Save now",shortcut,"S"],["Bold",shortcut,"B"],["Italic",shortcut,"I"],
      ["Strikethrough",shortcut,"Shift","X"],["Insert link",shortcut,"K"],
      ["Inline code",shortcut,"`"],["Formatting toolbar","Alt","F10"],
      ["Close menu or dialog","Esc"],["Keyboard shortcuts","?"]
    ];
    dialog("Keyboard shortcuts",bindings.map(([name,...keys]) =>
      `<div class="shortcut">${name}<span>${keys.map(k => `<kbd>${k}</kbd>`).join("")}</span></div>`).join(""));
  }


  // Formatting operations use native textarea selection indexes, including on touch.
  const tools = [
    ["bold","Bold"],["italic","Italic"],["strike","Strikethrough"],["highlight","Highlight"],null,
    ["h1","Heading 1","H₁"],["h2","Heading 2","H₂"],["h3","Heading 3","H₃"],["quote","Blockquote"],null,
    ["list","Bulleted list"],["ordered","Numbered list"],["task","Task list"],null,
    ["link","Insert link"],["code","Inline code"],["blockCode","Fenced code"],null,
    ["math","Inline math",'<span class="math-key">ƒ</span>'],["sigma","Block math"]
  ];
  const wrappers = {
    bold:["**","bold text"],italic:["*","italic text"],strike:["~~","removed text"],
    highlight:["==","highlight"],code:["`","code"],math:["$","x^2"]
  };
  const lineTools = {h1:"# ",h2:"## ",h3:"### ",quote:"> ",list:"- ",ordered:"1. ",task:"- [ ] "};
  function transform(value,from,to,action) {
    const selected = value.slice(from,to);
    const patch = (insert,start = 0,end = insert.length) => ({from,to,insert,start:from+start,end:from+end});
    if (wrappers[action]) {
      const [token,example] = wrappers[action];
      const n = token.length;
      if (from >= n && value.slice(from-n,from) === token && value.slice(to,to+n) === token) {
        from -= n;
        to += n;
        return patch(selected);
      }
      if (selected.length >= n*2 && selected.startsWith(token) && selected.endsWith(token)) {
        return patch(selected.slice(n,-n));
      }
      const text = selected || example;
      const space = token === "`" && (text.startsWith("`") || text.endsWith("`")) ? " " : "";
      const sep = token === "`" && text.includes("`") ? "`".repeat((text.match(/`+/g) || []).reduce((max,s) => Math.max(max,s.length),0) + 1) : token;
      return patch(sep + space + text + space + sep,sep.length + space.length,sep.length + space.length + text.length);
    }
    if (action === "link") {
      const text = selected || "link text";
      return patch(`[${text}](https://)`,text.length+3,text.length+11);
    }
    if (action === "blockCode" || action === "sigma") {
      const math = action === "sigma";
      const example = selected || (math ? "\\frac{a}{b}" : "code");
      const marks = example.match(/`+/g) || [];
      const fence = math ? "$$" : "`".repeat(marks.reduce((max,x) => Math.max(max,x.length + 1),3));
      const before = !from || value[from-1] === "\n" ? "" : "\n";
      const after = to === value.length || value[to] === "\n" ? "" : "\n";
      const prefix = before + fence + "\n";
      return patch(prefix + example + "\n" + fence + after,prefix.length,prefix.length + example.length);
    }
    if (lineTools[action]) {
      if (from !== to && value[to-1] === "\n") to--;
      from = from ? value.lastIndexOf("\n",from-1) + 1 : 0;
      const end = value.indexOf("\n",to);
      to = end < 0 ? value.length : end;
      const lines = value.slice(from,to).split("\n");
      const prefix = lineTools[action];
      const remove = lines.every(line => action === "ordered" ? /^\d+\. /.test(line) : line.startsWith(prefix));
      const result = lines.map((line,i) => {
        if (remove) return action === "ordered" ? line.replace(/^\d+\. /,"") : line.slice(prefix.length);
        const plain = line.replace(/^(?:#{1,6} |> |[-*+] (?:\[[ xX]\] )?|\d+\. )/,"");
        return (action === "ordered" ? (i+1) + ". " : prefix) + plain;
      }).join("\n");
      return patch(result, lines.length === 1 && !remove ? prefix.length : 0);
    }
  }
  function format(action) {
    if (!current || !editing) return;
    const p = transform(editor.value,editor.selectionStart,editor.selectionEnd,action);
    if (!p) return;
    editor.focus({preventScroll:true});
    editor.setSelectionRange(p.from,p.to);
    // Native insertion preserves the browser's undo stack where supported.
    let inserted = false;
    try { inserted = document.execCommand("insertText",false,p.insert); } catch { /* Fallback below. */ }
    if (!inserted) editor.setRangeText(p.insert,p.from,p.to,"end");
    editor.setSelectionRange(p.start,p.end);
    if (current.body !== editor.value) { current.body = editor.value; change(); }
    positionTools();
  }

  const mirror = document.createElement("div");
  mirror.id = "mirror";
  mirror.setAttribute("aria-hidden","true");
  document.body.append(mirror);
  let frame = 0, composing = false, typingTimer;
  function positionTools() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!editing || !current) { toolbar.hidden = true; return; }
      if (!floating.matches) { toolbar.hidden = false; return; }
      const active = document.activeElement;
      if (composing || active !== editor && !toolbar.contains(active)) { toolbar.hidden = true; return; }
      // The mirror shares the editor's typography, padding and wrap width.
      const rect = editor.getBoundingClientRect();
      const caret = editor.selectionDirection === "backward" ? editor.selectionStart : editor.selectionEnd;
      mirror.style.width = editor.clientWidth + "px";
      const marker = document.createElement("span");
      marker.textContent = "\u200b";
      const lineEnd = editor.value.indexOf("\n",caret);
      mirror.replaceChildren(editor.value.slice(0,caret), marker, editor.value.slice(caret,lineEnd < 0 ? undefined : lineEnd));
      const box = marker.getBoundingClientRect();
      const y = rect.top + box.top - editor.scrollTop;
      const x = rect.left + box.left - editor.scrollLeft;
      if (y < rect.top - 5 || y > rect.bottom) { toolbar.hidden = true; return; }
      toolbar.hidden = false;
      const min = Math.max(10,$("workspace").getBoundingClientRect().left + 8);
      const left = Math.min(innerWidth-toolbar.offsetWidth-10,Math.max(min,x-toolbar.offsetWidth/2));
      const above = y - toolbar.offsetHeight - 12;
      const below = y + box.height + 12;
      const nearEnd = below + toolbar.offsetHeight > rect.bottom;
      const hasSelection = editor.selectionStart !== editor.selectionEnd;
      // Keep the last lines of a draft readable while typing.
      const top = (hasSelection || nearEnd) && above > $("paper").getBoundingClientRect().top ? above : below;
      toolbar.style.left = Math.max(8,left) + "px";
      toolbar.style.top = top + "px";
    });
  }
  function initTools() {
    toolbar.innerHTML = tools.map(t => t ?
      `<button type="button" data-tool="${t[0]}" aria-label="${t[1]}" title="${t[1]}">${t[2] || icon(t[0])}</button>` :
      '<span class="separator" aria-hidden="true"></span>').join("");
    toolbar.addEventListener("mousedown",e => e.preventDefault());
    toolbar.addEventListener("click",e => {
      const button = e.target.closest("button");
      if (button) format(button.dataset.tool);
    });
    toolbar.addEventListener("focusout",positionTools);
    toolbar.onkeydown = e => {
      if (e.key === "Escape") { editor.focus(); return; }
      if (!["ArrowLeft","ArrowRight"].includes(e.key)) return;
      e.preventDefault();
      const buttons = [...toolbar.querySelectorAll("button")];
      const index = buttons.indexOf(document.activeElement) + (e.key === "ArrowRight" ? 1 : -1);
      buttons[(index + buttons.length) % buttons.length].focus();
    };
    for (const name of ["focus","blur","scroll","click","select","pointerup"]) editor.addEventListener(name,positionTools);
    editor.onkeyup = e => {
      if (e.key.length > 1 && !["Backspace","Delete","Enter","Shift"].includes(e.key)) positionTools();
    };
    editor.oncompositionstart = () => { composing = true; positionTools(); };
    editor.oncompositionend = () => { composing = false; positionTools(); };
    titleInput.oninput = () => { current.title = titleInput.value; change(); };
    titleInput.onkeydown = e => {
      if (e.key === "Enter" && !e.isComposing && !e.ctrlKey && !e.metaKey) { e.preventDefault(); editor.focus(); }
    };
    editor.oninput = () => {
      current.body = editor.value;
      change();
      if (floating.matches) {
        toolbar.hidden = true;
        clearTimeout(typingTimer);
        typingTimer = setTimeout(positionTools,550);
      }
    };
    floating.addEventListener("change",positionTools);
    window.addEventListener("resize",positionTools);
  }

  function keydown(e) {
    if (e.isComposing || e.defaultPrevented || $("dialog").open) return;
    const key = e.key.toLowerCase();
    const mod = e.ctrlKey || e.metaKey;
    const inField = e.target.matches("textarea,input");
    if (key === "escape") {
      if (!$("noteMenu").hidden) { closeMenu(); $("more").focus(); }
      else if (e.target === $("search") && $("search").value) { $("search").value = ""; showNotes(); }
      else if (!$("shade").hidden) drawer(false,true);
      else if (inField) e.target.blur();
      return;
    }
    if (key === "tab" && !$("shade").hidden) {
      const first = $("collapse"), last = $("shortcuts");
      if (e.shiftKey && e.target === first) { e.preventDefault(); last.focus(); }
      if (!e.shiftKey && e.target === last) { e.preventDefault(); first.focus(); }
    }
    let run;
    if (mod && key === "s") run = saveNow;
    else if (!mod && e.altKey && key === "n") run = () => addNote();
    else if (mod && key === "enter" && current) run = () => { closeMobile(); view(!editing); };
    else if (e.target === editor) {
      const action = mod && (e.shiftKey ? {x:"strike"} : {b:"bold",i:"italic",k:"link","`":"code"})[key];
      if (action) run = () => format(action);
      else if (e.altKey && key === "f10") run = () => {
        positionTools();
        requestAnimationFrame(() => toolbar.querySelector("button").focus());
      };
    } else if (!inField && !mod && !e.altKey) {
      if (key === "/") run = () => { drawer(true); $("search").focus(); $("search").select(); };
      if (key === "?") run = shortcuts;
    }
    if (run) { e.preventDefault(); closeMenu(); run(); }
  }

  function bindEvents() {
    $("expand").onclick = () => drawer(true,true);
    $("collapse").onclick = $("shade").onclick = () => drawer(false,true);
    desktop.addEventListener("change",() => drawer(desktop.matches));
    $("new").onclick = $("first").onclick = () => addNote();
    $("search").oninput = showNotes;
    $("search").onkeydown = e => {
      if (e.key === "Enter") $("notes").querySelector("button")?.click();
    };
    $("notes").onclick = e => {
      const row = e.target.closest("button[data-id]");
      if (row) openNote(notes.find(n => n.id === row.dataset.id));
    };
    $("read").onclick = () => { if (editing) view(false); };
    $("edit").onclick = () => { if (!editing) view(true); else editor.focus(); };
    $("preview").onclick = e => {
      const button = e.target.closest(".copy-code");
      if (button) copyCode(button);
    };
    $("preview").onchange = e => {
      if (!e.target.matches("input[data-line]")) return;
      const lines = current.body.split("\n");
      const i = Number(e.target.dataset.line);
      lines[i] = lines[i].replace(/\[[ xX]\]/, e.target.checked ? "[x]" : "[ ]");
      current.body = lines.join("\n");
      change();
    };
    $("pin").onclick = $("menuPin").onclick = pin;
    $("more").onclick = () => {
      if (!$("noteMenu").hidden) closeMenu();
      else {
        $("noteMenu").hidden = false;
        $("more").setAttribute("aria-expanded","true");
        $("save").focus();
      }
    };
    document.addEventListener("click",e => { if (!e.target.closest("#more")) closeMenu(); });
    document.addEventListener("focusin",e => { if (!e.target.closest("#more,#noteMenu")) closeMenu(); });
    $("status").onclick = $("save").onclick = saveNow;
    $("delete").onclick = remove;
    $("duplicate").onclick = () => addNote(true);
    $("download").onclick = () => {
      const filename = titleOf(current).replace(/[\\/:*?"<>|\x00-\x1f]/g,"-").slice(0,100);
      download("# " + titleOf(current) + "\n\n" + current.body,filename + ".md","text/markdown;charset=utf-8");
    };
    $("theme").onclick = () => {
      explicitTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      preference("theme",explicitTheme);
      setTheme();
    };
    dark.addEventListener("change",setTheme);
    $("shortcuts").onclick = shortcuts;
    $("backup").onclick = $("backupWarning").onclick = $("emptyRestore").onclick = () => backupDialog();
    $("close").onclick = () => $("dialog").close();
    $("dialog").onclick = e => {
      if (e.target !== $("dialog")) return;
      const r = e.target.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) $("dialog").close();
    };
    document.addEventListener("keydown",keydown);
    document.addEventListener("visibilitychange",() => { if (document.hidden) flush(); });
    window.addEventListener("pagehide",flush);
    window.addEventListener("beforeunload",e => {
      flush();
      if (dirty) { e.preventDefault(); e.returnValue = ""; }
    });
    window.addEventListener("storage",e => {
      if (e.key !== Notebook.key && e.key !== null) return;
      if (e.newValue !== snapshot) { issue = "conflict"; status(); }
    });
  }

  paintIcons(document);
  const savedTheme = preference("theme");
  if (savedTheme === "dark" || savedTheme === "light") explicitTheme = savedTheme;
  setTheme();
  loadNotes();
  initTools();
  bindEvents();
  drawer(desktop.matches);
  const selectedId = preference("selected");
  openNote(notes.find(n => n.id === selectedId) || notes[0]);
})();
