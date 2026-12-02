'use strict';
// Fast byte comparison for large outputs: assert.deepEqual on a mismatch builds a diff of hundreds
// of thousands of bytes and runs for minutes instead of failing (review v1.1.4 plan М2).
const assert = require('node:assert/strict');

function firstDiff(a, b) {
  if (a.length !== b.length) return -2;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return i;
  return -1;
}

function assertSameBytes(a, b, msg) {
  const i = firstDiff(a, b);
  if (i === -1) return;
  const why = i === -2 ? `lengths differ: ${a.length} vs ${b.length}` : `first difference at ${i}: ${a[i]} vs ${b[i]}`;
  assert.fail(`${msg || 'bytes differ'}: ${why}`);
}

// The settings with the v1.1.0-1.1.3 threshold measure, for comparisons with the frozen cores.
function asMax(s) {
  return Object.assign({ thresholdBy: 'max' }, s);
}

module.exports = { firstDiff, assertSameBytes, asMax };
