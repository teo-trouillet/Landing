import {
  createElement as icon,
  Monitor,
  Smartphone,
  Tablet,
  Maximize,
  Eraser,
} from 'lucide'
import { clear } from './preview'

const stage = document.querySelector('#stage'),
  frame = stage.querySelector('iframe')
const dimensions = document.querySelector('#dimensions')
const devices = [
  [0, Maximize, 'Adapter à la fenêtre'],
  [390, Smartphone, 'Téléphone'],
  [768, Tablet, 'Tablette'],
  [1366, Monitor, 'Ordinateur'],
]
let width = 0,
  fixedHeight = 0,
  manualZoom = 0
function resize() {
  const { clientWidth: w, clientHeight: h } = stage
  if (!w || !h) return
  const space = width ? 20 : 0
  const scale = manualZoom
    ? manualZoom / 100
    : width
      ? Math.max(
          0.05,
          Math.min(
            1,
            (w - space) / width,
            fixedHeight ? (h - space) / fixedHeight : 1,
          ),
        )
      : 1
  const height = fixedHeight || Math.round((h - space) / scale)
  frame.style.width = (width || w) + 'px'
  frame.style.height = height + 'px'
  stage.style.overflow = manualZoom ? 'auto' : 'hidden'
  frame.style.left = manualZoom ? '0' : ''
  frame.style.translate = manualZoom ? '0 0' : ''
  frame.style.transformOrigin = manualZoom ? 'top left' : ''
  frame.style.transform = 'scale(' + scale + ')'
  dimensions.textContent =
    (width || w) +
    ' × ' +
    height +
    (scale !== 1 ? ' · ' + Math.round(scale * 100) + ' %' : '')
}
function select(device) {
  width = device
  fixedHeight = 0
  manualZoom = 0
  stage.classList.toggle('sized', !!width)
  for (const btn of document.querySelectorAll('.device'))
    btn.setAttribute('aria-pressed', +btn.value === width)
  resize()
}
for (const [size, symbol, name] of devices) {
  const btn = document.createElement('button')
  btn.className = 'device'
  btn.value = size
  btn.title = name + (size ? ' · ' + size + ' px' : '')
  btn.setAttribute('aria-label', btn.title)
  btn.append(icon(symbol))
  btn.onclick = () => select(size)
  document.querySelector('#devices').append(btn)
}
const erase = document.querySelector('#erase')
erase.append(icon(Eraser))
erase.onclick = (e) => {
  e.preventDefault()
  clear()
}
select(0)
new ResizeObserver(resize).observe(stage)
export function configureSize(w, h, zoom) {
  fixedHeight = h
  manualZoom = zoom
  width = w
  stage.classList.toggle('sized', !!width)
  for (const btn of document.querySelectorAll('.device'))
    btn.setAttribute('aria-pressed', false)
  resize()
}
export function dimensionsNow() {
  return [
    width || stage.clientWidth,
    fixedHeight || frame.offsetHeight,
    manualZoom,
  ]
}
