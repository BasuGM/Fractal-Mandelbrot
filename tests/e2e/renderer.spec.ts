import { test, expect } from "@playwright/test";
import {
  vertexSource,
  mandelbrotKernel,
  perturbationKernel,
} from "../../src/engine/shaders";
import { orbitBudget, referenceOrbit } from "../../src/engine/orbit";
import { defaultView, viewLink } from "../../src/config/view";
import { escapeTime } from "../../src/engine/math";
import type { Surface } from "../../src/components/canvas";
test("GPU kernel agrees with stable reference fixtures", async ({ page }) => {
  await page.goto("/explore");
  const points = [
    [0, 0],
    [-1, 0],
    [-2, 0],
    [0, 1],
    [1, 0],
    [2, 0],
    [3, 0],
    [-0.75, 0.1],
    [-0.4, 0.8],
    [0.3, 0.6],
  ];
  const results = await page.evaluate(
    ({ vertexSource, mandelbrotKernel, points }) => {
      const c = document.createElement("canvas");
      c.width = c.height = 1;
      const gl = c.getContext("webgl2")!;
      const program = gl.createProgram()!;
      const fragment =
        "#version 300 es\nprecision highp float;precision highp int;uniform vec2 point;out vec4 result;" +
        mandelbrotKernel +
        "void main(){vec2 r=escapeTime(point,160);int n=int(r.x);int s=int(round(r.y*256.));result=vec4(float(n),float(s>>8),float(s&255),255.)/255.;}";
      for (const [kind, src] of [
        [gl.VERTEX_SHADER, vertexSource],
        [gl.FRAGMENT_SHADER, fragment],
      ] as const) {
        const shader = gl.createShader(kind)!;
        gl.shaderSource(shader, src);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
          throw Error(gl.getShaderInfoLog(shader) ?? "compile failed");
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS))
        throw Error("Link failed");
      gl.useProgram(program);
      gl.disable(gl.DITHER);
      const point = gl.getUniformLocation(program, "point");
      const pixels = new Uint8Array(4);
      const rows = points.map(([re, im]) => {
        gl.uniform2f(point, re, im);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        return { n: pixels[0], smooth: pixels[1] + pixels[2] / 256 };
      });
      gl.deleteProgram(program);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      return rows;
    },
    { vertexSource, mandelbrotKernel, points },
  );
  points.forEach(([re, im], i) => {
    const ref = escapeTime({ re, im }, 160);
    expect(results[i].n).toBe(ref.escaped ? ref.iterations : 0);
    if (ref.smooth !== null)
      expect(Math.abs(results[i].smooth - ref.smooth)).toBeLessThan(0.015);
  });
});
test("the periodic-orbit GPU pass agrees with a 160-bit direct orbit", async ({
  page,
}) => {
  await page.goto("/explore");
  const points = [
    { re: "-0.000031", im: "0.999989" },
    { re: "0.000011", im: "1.000023" },
    { re: "0.000028", im: "0.999996" },
    { re: "-2.3e-11", im: "0.999999999986" },
    { re: "3.4e-11", im: "1.000000000032" },
    { re: "1.5e-11", im: "0.999999999971" },
    { re: "0", im: "1" },
  ];
  const actual = await page.evaluate(
    ({ vertexSource, perturbationKernel, points, budget }) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      const gl = canvas.getContext("webgl2", { antialias: false })!;
      const program = gl.createProgram()!;
      const fragment = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 delta;
uniform int budget;
out vec4 color;
${perturbationKernel}
void main(){
  vec2 r=escapePerturbed(delta,budget);
  int n=int(r.x), s=int(round(r.y*128.0));
  color=vec4(float(n>>8),float(n&255),float(s>>8),float(s&255))/255.0;
}`;
      for (const [type, source] of [
        [gl.VERTEX_SHADER, vertexSource],
        [gl.FRAGMENT_SHADER, fragment],
      ] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
          throw new Error(
            gl.getShaderInfoLog(shader) ?? "Shader compilation failed",
          );
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS))
        throw new Error(gl.getProgramInfoLog(program) ?? "Program link failed");
      gl.useProgram(program);
      gl.disable(gl.DITHER);
      gl.uniform1i(gl.getUniformLocation(program, "budget"), budget);
      const delta = gl.getUniformLocation(program, "delta");
      const pixel = new Uint8Array(4);
      const samples = points.map(({ re, im }) => {
        gl.uniform2f(delta, Number(re), Number(im) - 1);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        return {
          escaped: (pixel[0] << 8) + pixel[1],
          smooth: ((pixel[2] << 8) + pixel[3]) / 128,
        };
      });
      gl.deleteProgram(program);
      return samples;
    },
    {
      points,
      vertexSource,
      perturbationKernel,
      budget: orbitBudget,
    },
  );
  points.forEach(({ re, im }, i) => {
    const { escaped, data } = referenceOrbit(re, im, orbitBudget);
    expect(actual[i].escaped, `${re} + ${im}i`).toBe(escaped);
    if (escaped) {
      const magnitude = Math.hypot(data[escaped * 2], data[escaped * 2 + 1]);
      const smooth = escaped + 1 - Math.log2(Math.log(magnitude));
      expect(Math.abs(actual[i].smooth - smooth)).toBeLessThan(0.04);
    }
  });
});
test("resize, idle scheduler, context restoration and camera uniforms", async ({
  page,
}) => {
  await page.goto(viewLink(defaultView));
  const c = page.locator("canvas");
  await expect(c).toHaveAttribute("data-status", "ready");
  await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  await expect(page.getByTestId("magnification")).toHaveText("2×");
  await page.setViewportSize({ width: 700, height: 860 });
  const snapshot = () =>
    c.evaluate((el) => (el as Surface).fractalDiagnostics!());
  await expect.poll(async () => (await snapshot()).width).toBe(700);
  await page.waitForTimeout(300);
  const settled = await snapshot();
  await page.waitForTimeout(350);
  expect((await snapshot()).frames).toBe(settled.frames);
  await c.evaluate((el) => {
    const g = (el as Surface).getContext("webgl2")!;
    const ext = g.getExtension("WEBGL_lose_context")!;
    ext.loseContext();
    setTimeout(() => ext.restoreContext(), 350);
  });
  await expect(c).toHaveAttribute("data-status", "lost");
  await expect(c).toHaveAttribute("data-status", "ready");
  await expect(page.getByTestId("magnification")).toHaveText("2×");
  const span = await c.evaluate((el) => {
    const gl = (el as Surface).getContext("webgl2")!;
    const prog = gl.getParameter(gl.CURRENT_PROGRAM);
    return gl.getUniform(prog, gl.getUniformLocation(prog, "span")!);
  });
  expect(span).toBeCloseTo(1.8, 5);
});
test("palette updates reuse the program and unmount disposes it", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    const create = gl.createProgram,
      del = gl.deleteProgram;
    const record = { created: 0, deleted: 0 };
    Object.assign(window, { programs: record });
    gl.createProgram = function () {
      record.created++;
      return create.call(this);
    };
    gl.deleteProgram = function (p) {
      record.deleted++;
      del.call(this, p);
    };
  });
  await page.goto(viewLink(defaultView));
  const c = page.locator("canvas");
  await expect(c).toHaveAttribute("data-status", "ready");
  const counters = () =>
    page.evaluate(
      () =>
        (
          window as unknown as Window & {
            programs: { created: number; deleted: number };
          }
        ).programs,
    );
  const before = await counters();
  await page.getByRole("button", { name: "Color palette" }).click();
  await page.getByRole("button", { name: "Solar" }).click();
  await expect(page.getByRole("button", { name: "Color palette" })).toHaveText(
    "Solar",
  );
  expect((await counters()).created).toBe(before.created);
  const count = await c.evaluate((el) => {
    const gl = (el as Surface).getContext("webgl2")!;
    return gl.getUniform(
      gl.getParameter(gl.CURRENT_PROGRAM),
      gl.getUniformLocation(gl.getParameter(gl.CURRENT_PROGRAM), "stopCount")!,
    );
  });
  expect(count).toBe(8);
  await page.getByRole("link", { name: "Gallery", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Mathematical destinations.",
  );
  expect((await counters()).deleted).toBeGreaterThan(before.deleted);
});
