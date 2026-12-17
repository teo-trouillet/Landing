import { bridge } from './bridge'
import { parser as htmlParser } from '@lezer/html'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
let host,
  cssUpdate,
  ready = false,
  scroll = 0,
  last = '',
  sources = new Map(),
  seq = 0
export function connectPreview(api) {
  host = api
}
function send(data) {
  frame.contentWindow?.postMessage({ ...data, revision }, '*')
}
export function inspect(value) {
  send({ inspect: value })
}
export function tryStyle(style, value) {
  send({ style, value })
}
export async function patchStyles(paths) {
  if (!ready || !cssUpdate || !paths.length) return false
  const ticket = ++seq
  return cssUpdate(paths, ticket)
}
function mark(source) {
  const positions = []
  htmlParser.parse(source).iterate({
    enter({ name, from, to }) {
      if (name !== 'OpenTag' && name !== 'SelfClosingTag') return
      const tag = source.slice(from, to).match(/^<[a-zA-Z][\w:-]*/)
      if (tag) positions.push([from, from + tag[0].length])
    },
  })
  let out = '',
    index = 0
  for (const [offset, end] of positions) {
    out += source.slice(index, end) + ' data-landing-source="' + offset + '"'
    index = end
  }
  return out + source.slice(index)
}
// Documents isolés par une iframe sans accès à l’origine de l’IDE.
const frame = document.querySelector('iframe')
const log = document.querySelector('#console pre'),
  count = document.querySelector('#console span')
let revision = 0,
  lines = 0
export function clear() {
  log.textContent = count.textContent = ''
  lines = 0
}
window.addEventListener('message', (e) => {
  if (e.source !== frame.contentWindow || e.data?.revision !== revision) return
  const d = e.data
  if (d.ready) {
    ready = true
    host?.overflow(d.overflow === true)
  }
  if (Number.isFinite(d.scroll)) scroll = d.scroll
  if (
    d.inspect &&
    host?.armed() &&
    typeof d.selector === 'string' &&
    d.selector.length < 500 &&
    Array.isArray(d.classes) &&
    d.values &&
    typeof d.values === 'object'
  )
    host.inspect(d, last)
  if (
    e.source !== frame.contentWindow ||
    e.data?.revision !== revision ||
    typeof e.data.msg !== 'string' ||
    lines >= 250
  )
    return
  const item = document.createElement('span')
  item.className = e.data.error
    ? 'log-error'
    : e.data.warn
      ? 'log-warning'
      : 'log-info'
  item.textContent =
    (e.data.error ? 'Erreur · ' : e.data.warn ? 'Attention · ' : '') +
    e.data.msg.slice(0, 2000) +
    '\n'
  if (d.error && Number.isInteger(d.line) && d.line > 0) {
    const path = sources.get(d.src) || last
    item.prepend(host.link(path, d.line))
  }
  log.append(item)
  count.textContent = '(' + ++lines + ')'
  if (e.data.error) document.querySelector('#console').open = true
})
export function resolve(base, path) {
  try {
    const url = new URL(
      path,
      new URL(
        base.split('/').map(encodeURIComponent).join('/'),
        'https://local.invalid/',
      ),
    )
    if (url.origin === 'https://local.invalid')
      return decodeURIComponent(url.pathname.slice(1))
  } catch {}
}
function data(blob) {
  return new Promise((ok, fail) => {
    const r = new FileReader()
    r.onload = () => ok(r.result)
    r.onerror = () => fail(r.error)
    r.readAsDataURL(blob)
  })
}
export function stopPreview() {
  ready = false
  cssUpdate = null
  last = ''
  scroll = 0
  revision++
  frame.srcdoc = ''
  clear()
}
export async function render(path, read) {
  ready = false
  cssUpdate = null
  seq++
  if (last !== path) scroll = 0
  last = path
  const rev = ++revision,
    map = new Map(),
    sheets = new Set()
  clear()
  if (!path) {
    frame.srcdoc =
      '<p style="font:14px system-ui;padding:20px">Ouvrez un fichier HTML ou JavaScript pour lancer un aperçu.</p>'
    return
  }
  const assets = new Map()
  async function url(base, ref) {
    const key = resolve(base, ref)
    if (!key) return ref
    if (!assets.has(key)) {
      const blob = await read(key)
      assets.set(key, blob ? await data(blob) : '')
    }
    if (assets.get(key)) map.set(assets.get(key), key)
    return assets.get(key)
  }
  async function styles(css, base) {
    let out = '',
      i = 0
    for (const m of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) {
      const ref = m[1].trim()
      if (ref.startsWith('#')) continue
      const value = await url(base, ref)
      out += css.slice(i, m.index) + 'url("' + value + '")'
      i = m.index + m[0].length
    }
    return out + css.slice(i)
  }
  const doc = document.implementation.createHTMLDocument('')
  const root = doc.createElement('template')
  const js = /\.m?js$/i.test(path)
  const source = js ? '' : await (await read(path)).text()
  if (rev !== revision) return
  if (/\.(md|markdown|svg)$/i.test(path)) {
    const svg = /\.svg$/i.test(path)
    const clean = svg
      ? '<img style="max-width:100%" src="' +
        (await data(new Blob([source], { type: 'image/svg+xml' }))) +
        '">'
      : DOMPurify.sanitize(marked.parse(source), {
          FORBID_TAGS: [
            'style',
            'form',
            'iframe',
            'link',
            'meta',
            'base',
            'script',
            'object',
            'embed',
          ],
          FORBID_ATTR: ['style', 'srcset', 'href'],
        })
    root.innerHTML = clean
    for (const img of root.content.querySelectorAll('img[src]'))
      if (!svg) img.src = await url(path, img.getAttribute('src'))
    if (rev === revision)
      frame.srcdoc = `<!doctype html><meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';img-src data:;base-uri 'none';form-action 'none'"><style>body{margin:24px;font:15px/1.65 system-ui;color:#202538}pre,code{background:#f1f4f9;border-radius:4px;padding:.2em}pre{padding:16px;overflow:auto}img{max-width:100%}td,th{padding:.35em;border:1px solid #ddd}table{border-collapse:collapse}</style>${root.innerHTML}`
    return
  }
  root.innerHTML = js ? '<script></script>' : mark(source)
  const all = (s) => root.content.querySelectorAll(s)
  for (const el of all('base,meta[http-equiv]')) el.remove()
  for (const el of all('style'))
    el.textContent = await styles(el.textContent, path)
  for (const el of all('link[rel="stylesheet"][href]')) {
    const key = resolve(path, el.getAttribute('href')),
      blob = await read(key)
    if (!blob) continue
    el.dataset.landingSheet = key
    sheets.add(key)
    el.href = await data(
      new Blob([await styles(await blob.text(), key)], { type: 'text/css' }),
    )
  }
  for (const el of all(
    'img[src],source[src],audio[src],video[src],script[src],link[rel="icon"]',
  )) {
    const attr = el.tagName === 'LINK' ? 'href' : 'src'
    el.setAttribute(attr, await url(path, el.getAttribute(attr)))
  }
  if (js)
    all('script')[0].src = await url(
      '',
      '/' + path.split('/').map(encodeURIComponent).join('/'),
    )
  const script =
    '<script>(' +
    bridge.toString() +
    ')(' +
    rev +
    ',' +
    Number(scroll) +
    ')</script>'
  if (rev === revision) {
    sources = map
    cssUpdate = async (paths, ticket) => {
      if (!paths.every((path) => sheets.has(path))) return false
      for (const key of paths) {
        const blob = await read(key)
        if (!blob) return false
        const href = await data(
          new Blob([await styles(await blob.text(), key)], {
            type: 'text/css',
          }),
        )
        if (ticket === seq && rev === revision) send({ sheet: key, url: href })
      }
      return true
    }
    if (js) document.querySelector('#console').open = true
    frame.srcdoc = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' data:; style-src 'unsafe-inline' data:; img-src data: blob:; media-src data:; font-src data:; base-uri 'none'; form-action 'none'">${script}${root.innerHTML}`
  }
}
