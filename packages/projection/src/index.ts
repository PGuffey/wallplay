import type { Quad } from '@wallplay/contracts'
import { homography } from '@wallplay/geometry'

// Use clip-space w for perspective-correct texture interpolation. Outside the
// quad the framebuffer stays black. Source UVs use a top-left origin.
export function projector(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: true })
  if (!gl) throw new Error('WebGL is unavailable. Enable graphics acceleration and restart Wallplay.')
  const program = gl.createProgram()!
  function attach(type: number, source: string) {
    const shader = gl!.createShader(type)!
    gl!.shaderSource(shader, source)
    gl!.compileShader(shader)
    if (!gl!.getShaderParameter(shader, gl!.COMPILE_STATUS)) throw Error(gl!.getShaderInfoLog(shader)!)
    gl!.attachShader(program, shader)
    gl!.deleteShader(shader)
  }
  attach(gl.VERTEX_SHADER, `
    attribute vec2 corner;
    uniform mat3 transform;
    varying vec2 uv;
    void main() {
      uv = corner;
      vec3 p = vec3(corner, 1.) * transform;
      gl_Position = vec4(2. * p.x - p.z, p.z - 2. * p.y, 0., p.z);
    }`)
  attach(gl.FRAGMENT_SHADER, `
    precision mediump float;
    uniform sampler2D frame;
    varying vec2 uv;
    void main() { gl_FragColor = texture2D(frame, uv); }`)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!)
  gl.useProgram(program)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0,0, 1,0, 0,1, 1,1]), gl.STATIC_DRAW)
  const pos = gl.getAttribLocation(program, 'corner')
  gl.enableVertexAttribArray(pos)
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0)
  const transform = gl.getUniformLocation(program, 'transform')
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  for (const param of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) {
    gl.texParameteri(gl.TEXTURE_2D, param, gl.CLAMP_TO_EDGE)
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  return {
    draw(source: HTMLCanvasElement | ImageBitmap, corners: Quad) {
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniformMatrix3fv(transform, false, homography(corners))
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },
    dispose() {
      gl.deleteBuffer(buffer)
      gl.deleteTexture(texture)
      gl.deleteProgram(program)
    },
  }
}
