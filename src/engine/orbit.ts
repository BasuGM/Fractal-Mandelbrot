// 160 fractional bits are used for independent precision fixtures.
const scale = 1n << 160n;
const toNumber = (value: bigint) => Number(value) / Number(scale);

function fixed(value: string) {
  const [coefficient, exponent = "0"] = value.toLowerCase().split("e");
  const [integer, fraction = ""] = coefficient.split(".");
  const digits = BigInt(integer + fraction);
  const places = Number(exponent) - fraction.length;
  return places >= 0
    ? digits * 10n ** BigInt(places) * scale
    : (digits * scale) / 10n ** BigInt(-places);
}

export const orbitCenter = { re: "0", im: "1" };
export const orbitBudget = 256;

export function referenceOrbit(re: string, im: string, budget: number) {
  const cr = fixed(re);
  const ci = fixed(im);
  const data = new Float32Array((budget + 1) * 2);
  let x = 0n;
  let y = 0n;
  for (let i = 1; i <= budget; i++) {
    [x, y] = [(x * x - y * y) / scale + cr, (2n * x * y) / scale + ci];
    data[2 * i] = toNumber(x);
    data[2 * i + 1] = toNumber(y);
    if (x * x + y * y > 4n * scale * scale) {
      return { data: data.subarray(0, (i + 1) * 2), escaped: i };
    }
  }
  return { data, escaped: 0 };
}
