// Levenshtein distance: minimum number of single-character edits
// (insertions, deletions, substitutions) needed to turn `a` into `b`.
// Classic dynamic-programming string algorithm, O(n*m) time/space.
function levenshteinDistance(a = '', b = '') {
  a = a.toLowerCase().trim();
  b = b.toLowerCase().trim();

  const n = a.length;
  const m = b.length;

  if (n === 0) return m;
  if (m === 0) return n;

  // dp[i][j] = edit distance between a[0..i) and b[0..j)
  let prevRow = Array.from({ length: m + 1 }, (_, j) => j);
  let currRow = new Array(m + 1).fill(0);

  for (let i = 1; i <= n; i++) {
    currRow[0] = i;
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      currRow[j] = Math.min(
        prevRow[j] + 1,      // deletion
        currRow[j - 1] + 1,  // insertion
        prevRow[j - 1] + cost // substitution
      );
    }
    [prevRow, currRow] = [currRow, prevRow];
  }

  return prevRow[m];
}

// Similarity score 0..1 (1 = identical) normalized by the longer string's length.
function similarity(a, b) {
  const longer = Math.max(a.length, b.length);
  if (longer === 0) return 1;
  return 1 - levenshteinDistance(a, b) / longer;
}

// Does `query` reasonably match `target`? Exact substring always wins.
// Otherwise fall back to edit-distance tolerance that scales with word length
// (short words tolerate 1 typo, longer words tolerate 2).
function fuzzyMatch(target, query) {
  if (!target || !query) return false;
  const t = target.toLowerCase().trim();
  const q = query.toLowerCase().trim();

  if (t.includes(q)) return true;

  const tolerance = q.length <= 4 ? 1 : 2;
  return levenshteinDistance(t, q) <= tolerance;
}

module.exports = { levenshteinDistance, similarity, fuzzyMatch };
