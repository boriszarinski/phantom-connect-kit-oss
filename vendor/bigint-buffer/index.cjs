// Pure JavaScript unsigned integer encoding. No native code or install script.
const { Buffer } = require('buffer');
function toBigIntBE(bytes) {
  const hex = Buffer.from(bytes).toString('hex');
  return hex ? BigInt(`0x${hex}`) : 0n;
}
function toBigIntLE(bytes) { return toBigIntBE(Buffer.from(bytes).reverse()); }
function toBufferBE(value, width) {
  if (typeof value !== 'bigint' || value < 0n) throw new RangeError('Expected an unsigned bigint');
  if (!Number.isSafeInteger(width) || width < 0 || width > 4096) throw new RangeError('Invalid buffer width');
  if (value >= (1n << BigInt(width * 8))) throw new RangeError('Integer does not fit buffer');
  if (width === 0) return Buffer.alloc(0);
  return Buffer.from(value.toString(16).padStart(width * 2, '0'), 'hex');
}
function toBufferLE(value, width) { return toBufferBE(value, width).reverse(); }
exports.toBigIntBE = toBigIntBE;
exports.toBigIntLE = toBigIntLE;
exports.toBufferBE = toBufferBE;
exports.toBufferLE = toBufferLE;
