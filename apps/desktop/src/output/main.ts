import type { Quad } from '@wallplay/contracts'
import { projector } from '@wallplay/projection'

type Packet = { image: ImageBitmap; corners: Quad }
const channelName = 'wallplay-output'

// Only the controller runs the simulation. The output window receives unwarped
// frames and maps them to native display pixels with the same projection pass.
export function connect(canvas: HTMLCanvasElement, source: HTMLCanvasElement) {
  const preview = projector(canvas)
  const channel = new BroadcastChannel(channelName)
  let external = false, busy = false, queued = false, closed = false
  let corners: Quad
  function send() {
    if (!external || !corners || closed) return
    if (busy) { queued = true; return }
    busy = true
    const profile = corners
    void createImageBitmap(source).then(image => {
      if (!closed && external) channel.postMessage({ image, corners: profile })
      image.close()
    }).finally(() => {
      busy = false
      if (queued) { queued = false; send() }
    })
  }
  channel.onmessage = e => {
    external = e.data === 'ready'
    if (external) send()
  }
  return {
    draw(next: Quad) {
      corners = next
      preview.draw(source, corners)
      send()
    },
    dispose() { closed = true; channel.close(); preview.dispose() },
  }
}

export function outputWindow() {
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'width:100vw;height:100vh;display:block;cursor:none'
  document.body.append(canvas)
  const output = projector(canvas)
  const channel = new BroadcastChannel(channelName)
  let last: Packet | undefined
  function paint() {
    if (!last) return
    const w = Math.round(innerWidth * devicePixelRatio), h = Math.round(innerHeight * devicePixelRatio)
    if (canvas.width !== w) canvas.width = w
    if (canvas.height !== h) canvas.height = h
    output.draw(last.image, last.corners)
  }
  channel.onmessage = (e: MessageEvent<Packet>) => {
    last?.image.close()
    last = e.data
    paint()
  }
  window.addEventListener('resize', paint)
  window.addEventListener('pagehide', () => {
    channel.postMessage('closed')
    channel.close()
    last?.image.close()
    output.dispose()
  })
  channel.postMessage('ready')
}
