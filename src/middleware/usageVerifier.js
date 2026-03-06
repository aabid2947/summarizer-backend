/**
 * @module middleware/usageVerifier
 * @description The "Smell Test" — flags statistically impossible usage
 * reports before they hit the database. Since the backend can't see
 * actual user content, it relies on heuristics:
 *
 *   1. Single-batch ceiling  – no batch may claim > 500 000 tokens.
 *   2. Velocity check        – total tokens reported in the current
 *      request must not average > 50 000 tokens/second relative to
 *      the timestamp span.
 *   3. Negative / zero guard – every entry must have tokens > 0.
 */

const MAX_TOKENS_PER_ENTRY = 500_000;
const MAX_TOKENS_PER_SECOND = 50_000;

function usageVerifier(req, res, next) {
  const { entries } = req.body;

  if (!Array.isArray(entries) || entries.length === 0) {
    return res.status(400).json({ error: "entries[] is required." });
  }

  let totalTokens = 0;
  let minTs = Infinity;
  let maxTs = -Infinity;

  for (const entry of entries) {
    if (!entry.tokens || entry.tokens <= 0) {
      return res.status(400).json({ error: "Each entry must have tokens > 0." });
    }
    if (entry.tokens > MAX_TOKENS_PER_ENTRY) {
      return res.status(422).json({
        error: `Single entry exceeds ${MAX_TOKENS_PER_ENTRY} token ceiling.`,
        flagged: true,
      });
    }
    totalTokens += entry.tokens;

    const ts = new Date(entry.timestamp).getTime();
    if (!isNaN(ts)) {
      minTs = Math.min(minTs, ts);
      maxTs = Math.max(maxTs, ts);
    }
  }

  // velocity check — only meaningful when we have ≥ 2 dated entries
  if (minTs !== Infinity && maxTs !== -Infinity && maxTs > minTs) {
    const spanSeconds = (maxTs - minTs) / 1000;
    const tokensPerSecond = totalTokens / spanSeconds;
    if (tokensPerSecond > MAX_TOKENS_PER_SECOND) {
      return res.status(422).json({
        error: `Anomalous velocity: ${Math.round(tokensPerSecond)} tok/s exceeds limit.`,
        flagged: true,
      });
    }
  }

  // attach computed total for downstream use
  req.batchTokenTotal = totalTokens;
  next();
}

module.exports = usageVerifier;
