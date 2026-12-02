'use strict';

// Resolve the header mark in one place for the shared public pages, including
// article pages created at request time. Keep footer marks and page titles as-is.
const MARK = '/assets/img/brand-mark-v1.svg';
const OLD_MARK = /\bhref\s*=\s*["'](?:(?:\.\.\/)+|\/)?assets\/img\/favicon-64\.png["']/i;
const SHARED_STYLE = /(\bhref\s*=\s*)(["'])((?:(?:\.\.\/)+|\/)?assets\/css\/style\.css)(?:\?[^"']*)?\2/i;
const LOGO_SRC = /\bsrc\s*=\s*["'](?:(?:\.\.\/)+|\/)?assets\/img\/logo-horizontal\.png["']/i;
const HEADER = /<header\b[^>]*\bclass\s*=\s*["'][^"']*\bsite-header\b[^"']*["'][^>]*>[\s\S]*?<\/header>/i;

function publicBrandHtml(html) {
  if (!SHARED_STYLE.test(html)) return html;
  let result = html.replace(/<link\b[^>]*>/gi, tag => {
    if (OLD_MARK.test(tag) && /\brel\s*=\s*["'](?:shortcut\s+)?icon["']/i.test(tag))
      return '<link rel="icon" type="image/svg+xml" sizes="any" href="'+MARK+'">';
    return tag.replace(SHARED_STYLE, '$1$2$3?v=brand-mark-1$2');
  });
  return result.replace(HEADER, section => section.replace(
    /(<a\b[^>]*\bclass\s*=\s*["'])logo(["'][^>]*>\s*<img\b[^>]*>)/i,
    (full, a, b) => LOGO_SRC.test(b) ? a+'logo af-brand-icon'+b.replace(LOGO_SRC,'src="'+MARK+'"') : full
  ));
}
module.exports = { publicBrandHtml };
