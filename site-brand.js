'use strict';

// Keep the browser-tab mark separate from the horizontal site logo.
const MARK = '/assets/img/brand-mark-v1.svg';
const OLD_MARK = /\bhref\s*=\s*["'](?:(?:\.\.\/)+|\/)?assets\/img\/favicon-64\.png["']/i;
const SHARED_STYLE = /(\bhref\s*=\s*)(["'])((?:(?:\.\.\/)+|\/)?assets\/css\/style\.css)(?:\?[^"']*)?\2/i;

function publicBrandHtml(html) {
  if (!SHARED_STYLE.test(html)) return html;
  return html.replace(/<link\b[^>]*>/gi, tag => {
    if (OLD_MARK.test(tag) && /\brel\s*=\s*["'](?:shortcut\s+)?icon["']/i.test(tag))
      return '<link rel="icon" type="image/svg+xml" sizes="any" href="'+MARK+'">';
    return tag.replace(SHARED_STYLE, '$1$2$3?v=brand-mark-1$2');
  });
}
module.exports = { publicBrandHtml };
