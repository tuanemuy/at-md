import { Marked, Renderer, type Tokens } from "marked";
import xss, { escapeAttrValue } from "xss";

export async function mdToHtml(markdown: string) {
  const renderer = new Renderer();
  const marked = new Marked({
    renderer: {
      table(token: Tokens.Table) {
        return `<div>${renderer.table.apply(this, [token])}</div>`;
      },
      link({ href, title, text }: Tokens.Link) {
        return `<a target="_blank" rel="noreferrer noopener" href="${href}" title="${title}">${text}</a>`;
      },
    },
  });
  return marked.parse(markdown);
}

export function sanitizeHtml(html: string) {
  return xss(html, {
    onIgnoreTagAttr: (_tag, name, value) => {
      if (name === "class") {
        return `${name}="${escapeAttrValue(value)}"`;
      }
    },
  });
}
