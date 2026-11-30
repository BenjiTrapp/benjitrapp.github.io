// Splits Rouge's highlighted HTML into one balanced fragment per line.
// A token can span several lines (docstrings, block comments), so spans still
// open at a line break are closed there and reopened on the next line.
(function (root) {
  var TOKEN = /<span\b[^>]*>|<\/span>|[^<]+|</g;

  function splitLines(html) {
    var lines = [];
    var open = [];
    var current = '';
    var hasText = false;
    var match;

    TOKEN.lastIndex = 0;
    while ((match = TOKEN.exec(html)) !== null) {
      var token = match[0];
      if (token.charAt(0) === '<' && token.length > 1) {
        if (token.charAt(1) === '/') {
          open.pop();
        } else {
          open.push(token);
        }
        current += token;
        continue;
      }
      var parts = token.split('\n');
      for (var i = 0; i < parts.length; i++) {
        if (i > 0) {
          lines.push(current + repeat('</span>', open.length));
          current = open.join('');
          hasText = false;
        }
        current += parts[i];
        if (parts[i]) hasText = true;
      }
    }

    if (hasText || lines.length === 0) {
      lines.push(current);
    }
    return lines;
  }

  function repeat(s, n) {
    var out = '';
    for (var i = 0; i < n; i++) out += s;
    return out;
  }

  var api = { splitLines: splitLines };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.CodeLines = api;
  }
})(this);
