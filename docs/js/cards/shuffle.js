// Unbiased randomness for dealing: crypto.getRandomValues, with rejection sampling so
// every value below n is equally likely, and a Fisher–Yates shuffle built on it.

// A random integer in [0, n), n at most 2^32.
export function randomBelow(n) {
  if (!Number.isInteger(n) || n < 1 || n > 2 ** 32) throw new RangeError("randomBelow needs 1 ≤ n ≤ 2^32");
  const limit = 2 ** 32 - (2 ** 32 % n);
  let random;
  do random = crypto.getRandomValues(new Uint32Array(1))[0]; while (random >= limit);
  return random % n;
}

// A shuffled copy of any array; the array itself is left as it was.
export function shuffle(items) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swap = randomBelow(index + 1);
    [shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]];
  }
  return shuffled;
}
