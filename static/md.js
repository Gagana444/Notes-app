function esc(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function mdInline(raw) {
  let s = esc(raw);
  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\*)/g, "$1<em>$2</em>");
  s = s.replace(/~~([^~]+)~~/g, "<del>$1</del>");
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g,
    '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
  return s;
}

/* opts: { interactive: true, id: noteId } makes checklist boxes clickable */
function renderMarkdown(text, opts = {}) {
  const lines = String(text || "").split("\n");
  let html = "";
  let listKey = null;
  let listTag = null;
  let inCode = false;
  let code = [];

  const close = () => {
    if (listTag) html += `</${listTag}>`;
    listTag = null;
    listKey = null;
  };
  const open = (tag, cls = "") => {
    const key = tag + "." + cls;
    if (listKey !== key) {
      close();
      html += `<${tag}${cls ? ` class="${cls}"` : ""}>`;
      listTag = tag;
      listKey = key;
    }
  };

  lines.forEach((raw, i) => {
    if (/^\s*```/.test(raw)) {
      if (inCode) {
        html += `<pre><code>${esc(code.join("\n"))}</code></pre>`;
        code = [];
        inCode = false;
      } else {
        close();
        inCode = true;
      }
      return;
    }
    if (inCode) { code.push(raw); return; }

    let m;
    if ((m = raw.match(/^\s*[-*]\s\[( |x|X)\]\s?(.*)$/))) {
      open("ul", "tasks");
      const done = m[1] !== " ";
      const attrs = opts.interactive ? `data-note="${opts.id}" data-line="${i}"` : "disabled";
      html += `<li class="task${done ? " done" : ""}"><label><input type="checkbox" ${done ? "checked" : ""} ${attrs}><span>${mdInline(m[2])}</span></label></li>`;
    } else if ((m = raw.match(/^\s*[-*]\s+(.*)$/))) {
      open("ul");
      html += `<li>${mdInline(m[1])}</li>`;
    } else if ((m = raw.match(/^\s*\d+\.\s+(.*)$/))) {
      open("ol");
      html += `<li>${mdInline(m[1])}</li>`;
    } else {
      close();
      if ((m = raw.match(/^(#{1,3})\s+(.*)$/))) {
        html += `<div class="md-h md-h${m[1].length}">${mdInline(m[2])}</div>`;
      } else if ((m = raw.match(/^>\s?(.*)$/))) {
        html += `<blockquote>${mdInline(m[1])}</blockquote>`;
      } else if (/^\s*---+\s*$/.test(raw)) {
        html += "<hr>";
      } else if (raw.trim()) {
        html += `<p>${mdInline(raw)}</p>`;
      }
    }
  });

  if (inCode) html += `<pre><code>${esc(code.join("\n"))}</code></pre>`;
  close();
  return html;
}