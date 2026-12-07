import { fragmentSource, vertexSource, zoomFragment } from "./shaders";
import type { View } from "../config/view";
import type { ZoomFrame, ZoomRoute } from "./tour";

export function compileProgram(
  gl: WebGL2RenderingContext,
  vertex: string,
  fragment: string,
) {
  const program = gl.createProgram();
  if (!program) throw new Error("WebGL could not allocate a program.");
  const shaders: WebGLShader[] = [];
  try {
    for (const [type, source, label] of [
      [gl.VERTEX_SHADER, vertex, "vertex"],
      [gl.FRAGMENT_SHADER, fragment, "fragment"],
    ] as const) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error("WebGL could not allocate a shader.");
      shaders.push(shader);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw new Error(
          label + " shader failed: " + gl.getShaderInfoLog(shader),
        );
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(
        "Shader linking failed: " + gl.getProgramInfoLog(program),
      );
    return program;
  } catch (error) {
    gl.deleteProgram(program);
    throw error;
  } finally {
    for (const shader of shaders) gl.deleteShader(shader);
  }
}
function rgb(color: string) {
  return [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
}
type TimerExtension = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };
export type RenderPrecision = "float32" | "blended" | "perturbation";

function createPass(gl: WebGL2RenderingContext, fragment: string) {
  const program = compileProgram(gl, vertexSource, fragment);
  const uniforms = Object.fromEntries(
    [
      "resolution",
      "center",
      "span",
      "budget",
      "frequency",
      "offset",
      "stops[0]",
      "stopCount",
      "interior",
      "rotation",
      "nextRotation",
      "parameterOffset",
      "precisionMix",
      "referenceOrbit[0]",
      "repeatStart",
      "referenceLength",
      "focalOffset",
      "escapeShift",
      "nextSpan",
      "nextEscapeShift",
      "blend",
    ].map((name) => [name, gl.getUniformLocation(program, name)]),
  );
  return {
    program,
    uniforms,
    palette: undefined as View["palette"] | undefined,
  };
}

export class WebGLBackend {
  readonly gl: WebGL2RenderingContext;
  private readonly pass: ReturnType<typeof createPass>;
  private readonly timer: TimerExtension | null;
  private query: WebGLQuery | null = null;
  private pending = false;
  gpuMs: number | null = null;
  gpuSample = 0;
  constructor(canvas: HTMLCanvasElement, route?: ZoomRoute) {
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
    });
    if (!gl)
      throw new Error(
        "WebGL 2 is unavailable. Enable graphics acceleration or try another browser.",
      );
    this.gl = gl;
    const orbit = route?.orbit;
    this.pass = createPass(
      gl,
      route ? zoomFragment(!!route.intro, !!orbit) : fragmentSource,
    );
    if (orbit) {
      const { program, uniforms } = this.pass;
      gl.useProgram(program);
      gl.uniform2fv(uniforms["referenceOrbit[0]"], orbit.points.flat());
      gl.uniform1i(uniforms.repeatStart, orbit.points.length - orbit.period);
      gl.uniform1i(uniforms.referenceLength, orbit.points.length);
    }
    this.timer = gl.getExtension("EXT_disjoint_timer_query_webgl2");
    if (this.timer) this.query = gl.createQuery();
  }
  draw(
    view: View,
    width: number,
    height: number,
    budget: number,
    measure: boolean,
    zoom?: ZoomFrame,
  ) {
    const { gl, query, timer } = this;
    const { pass } = this;
    const { uniforms: u } = pass;
    if (this.pending && query && timer) {
      const disjoint = gl.getParameter(timer.GPU_DISJOINT_EXT);
      if (disjoint) {
        this.pending = false;
        this.gpuMs = null;
      } else if (gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
        this.gpuMs = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
        this.gpuSample++;
        this.pending = false;
      }
    }
    const timing = measure && query && timer && !this.pending;
    if (timing) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
    gl.viewport(0, 0, width, height);
    gl.useProgram(pass.program);
    gl.uniform2f(u.resolution, width, height);
    if (zoom) {
      gl.uniform1f(u.span, zoom.span);
      gl.uniform2f(u.rotation, ...zoom.rotation);
      gl.uniform2f(u.nextRotation, ...zoom.nextRotation);
      gl.uniform2f(u.center, zoom.center[0], zoom.center[1]);
      gl.uniform2f(u.parameterOffset, zoom.delta[0], zoom.delta[1]);
      gl.uniform1f(u.precisionMix, zoom.precisionMix);
      gl.uniform2f(u.focalOffset, zoom.focalOffset[0], zoom.focalOffset[1]);
      gl.uniform1f(u.escapeShift, zoom.escapeShift);
      gl.uniform1f(u.nextSpan, zoom.nextSpan);
      gl.uniform1f(u.nextEscapeShift, zoom.nextEscapeShift);
      gl.uniform1f(u.blend, zoom.blend);
    } else {
      gl.uniform2f(u.center, Number(view.camera.re), Number(view.camera.im));
      gl.uniform1f(u.span, Number(view.camera.width));
    }
    gl.uniform1i(u.budget, budget);
    if (pass.palette !== view.palette) {
      pass.palette = view.palette;
      gl.uniform3fv(u["stops[0]"], view.palette.stops.flatMap(rgb));
      gl.uniform3fv(u.interior, rgb(view.palette.interior));
      gl.uniform1f(u.frequency, view.palette.frequency);
      gl.uniform1f(u.offset, view.palette.offset);
      gl.uniform1i(u.stopCount, view.palette.stops.length);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (timing) {
      gl.endQuery(timer.TIME_ELAPSED_EXT);
      this.pending = true;
    }
  }
  dispose() {
    this.gl.deleteQuery(this.query);
    this.gl.deleteProgram(this.pass.program);
  }
}
