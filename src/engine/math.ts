export type Complex = { re: number; im: number };
export const add = (a: Complex, b: Complex): Complex => ({
  re: a.re + b.re,
  im: a.im + b.im,
});
export const multiply = (a: Complex, b: Complex): Complex => ({
  re: a.re * b.re - a.im * b.im,
  im: a.re * b.im + a.im * b.re,
});

// Count the update that first crosses the open radius-two circle.
export function escapeTime(c: Complex, limit: number) {
  let z: Complex = { re: 0, im: 0 };
  for (let n = 1; n <= limit; n++) {
    z = add(multiply(z, z), c);
    const norm = z.re * z.re + z.im * z.im;
    if (norm > 4)
      return {
        escaped: true,
        iterations: n,
        smooth: n + 1 - Math.log2(0.5 * Math.log(norm)),
      };
  }
  return { escaped: false, iterations: limit, smooth: null };
}
