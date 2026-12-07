import { fragmentSource, vertexSource } from "./shaders";
import type { View } from "../config/view";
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
export class WebGLBackend {
  readonly gl: WebGL2RenderingContext;
  readonly program: WebGLProgram;
  private readonly uniforms;
  private readonly timer: TimerExtension | null;
  private query: WebGLQuery | null = null;
  private pending = false;
  private palette?: View["palette"];
  gpuMs: number | null = null;
  constructor(canvas: HTMLCanvasElement) {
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
    this.program = compileProgram(gl, vertexSource, fragmentSource);
    this.uniforms = Object.fromEntries(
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
      ].map((name) => [name, gl.getUniformLocation(this.program, name)]),
    );
    this.timer = gl.getExtension("EXT_disjoint_timer_query_webgl2");
    if (this.timer) this.query = gl.createQuery();
  }
  draw(
    view: View,
    width: number,
    height: number,
    budget: number,
    measure: boolean,
  ) {
    const { gl, uniforms: u, query, timer } = this;
    if (this.pending && query && timer) {
      const disjoint = gl.getParameter(timer.GPU_DISJOINT_EXT);
      if (disjoint) {
        this.pending = false;
        this.gpuMs = null;
      } else if (gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
        this.gpuMs = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
        this.pending = false;
      }
    }
    const timing = measure && query && timer && !this.pending;
    if (timing) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
    gl.viewport(0, 0, width, height);
    gl.useProgram(this.program);
    gl.uniform2f(u.resolution, width, height);
    gl.uniform2f(u.center, Number(view.camera.re), Number(view.camera.im));
    gl.uniform1f(u.span, Number(view.camera.width));
    gl.uniform1i(u.budget, budget);
    if (this.palette !== view.palette) {
      this.palette = view.palette;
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
    this.gl.deleteProgram(this.program);
  }
}
