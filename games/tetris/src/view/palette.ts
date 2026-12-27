// Face colors. The straight piece is ice blue, the square is gold.
// In the original HTML the two zigzag comments are reversed relative to their silhouettes.
export const hues = {
  cyan: '#05D6FD', gold: '#FFC627', magenta: '#F13DBF',
  orange: '#FF7C27', blue: '#4974FF', red: '#FF334C', lime: '#7CE63F',
} as const

export const faces = [hues.cyan, hues.gold, hues.magenta, hues.orange, hues.blue, hues.red, hues.lime]

type Context = CanvasRenderingContext2D
const tileCache = new Map<string, HTMLCanvasElement>()

// Build one small, crisp bevel per color. The same swatch is used on all three canvases.
function tile(color: string) {
  const image = document.createElement('canvas')
  image.width = image.height = 20
  const c = image.getContext('2d')!
  const rect = (fill: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = fill
    c.fillRect(x, y, w, h)
  }
  rect(color, 0, 0, 19, 19)
  rect('#12053669', 0, 17, 19, 2)
  rect('#0A002E45', 17, 1, 2, 16)
  rect('#FFFFFF76', 0, 0, 19, 1)
  rect('#FFFFFF47', 0, 1, 1, 16)
  rect('#13053157', 3, 3, 13, 12)
  rect('#FFFFFF61', 4, 15, 12, 1)
  rect(color, 4, 4, 11, 11)
  rect('#19032C2A', 4, 4, 11, 11)
  rect('#FFFFFFED', 1, 1, 2, 2)
  return image
}

export function paint(ctx: Context, x: number, y: number, color: string) {
  let image = tileCache.get(color)
  if (!image) {
    image = tile(color)
    tileCache.set(color, image)
  }
  ctx.drawImage(image, x, y)
}

export function ghost(ctx: Context, x: number, y: number, color: string) {
  ctx.fillStyle = color + '26'
  ctx.fillRect(x + 1, y + 1, 17, 17)
  ctx.strokeStyle = color + 'A6'
  ctx.lineWidth = 1
  ctx.strokeRect(x + 1.5, y + 1.5, 16, 16)
}

export function backdrop(ctx: Context) {
  const { width, height } = ctx.canvas
  const gradient = ctx.createLinearGradient(0, 0, 0, height)
  gradient.addColorStop(0, '#0B1029')
  gradient.addColorStop(0.58, '#1D1A49')
  gradient.addColorStop(1, '#151536')
  ctx.fillStyle = '#07091C'
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = gradient
  for (let y = 0; y < height; y += 20) {
    for (let x = 0; x < width; x += 20) ctx.fillRect(x, y, 19, 19)
  }
}
