const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const path = require('node:path');
const fromSolana = createRequire(require.resolve('@solana/buffer-layout-utils'));
const resolved = fromSolana.resolve('bigint-buffer');
assert.equal(resolved, path.resolve(__dirname, '../vendor/bigint-buffer/index.cjs'), 'Solana must resolve the local pure-JS codec');
const codec = fromSolana('bigint-buffer');
for (const width of [0, 1, 8, 16, 32, 64]) {
  const max = (1n << BigInt(width * 8)) - 1n;
  for (const value of [0n, max / 2n, max]) {
    for (const order of ['LE', 'BE']) {
      const bytes = codec[`toBuffer${order}`](value, width);
      assert.equal(bytes.length, width);
      assert.equal(codec[`toBigInt${order}`](bytes), value);
    }
  }
  assert.throws(() => codec.toBufferLE(max + 1n, width), RangeError);
}
assert.equal(codec.toBufferLE(0x12345678n, 4).toString('hex'), '78563412');
assert.equal(codec.toBufferBE(0x12345678n, 4).toString('hex'), '12345678');
assert.throws(() => codec.toBufferBE(-1n, 8), RangeError);
assert.throws(() => codec.toBufferLE(1n, 1.5), RangeError);
assert.throws(() => codec.toBufferLE(1n, 4097), RangeError);
const input = Buffer.from('1234', 'hex');
codec.toBigIntLE(input);
assert.equal(input.toString('hex'), '1234');
console.log('Pure-JS bigint dependency and integer boundary checks passed');
