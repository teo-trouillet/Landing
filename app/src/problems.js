import { parser as js } from '@lezer/javascript'
import { parser as css } from '@lezer/css'
import { parser as html } from '@lezer/html'
import { localPath } from './intelligence'
export function scanProblems(path, text) {
  const out = []
  const add = (at, label, warn = false, fix = null) => {
    if (out.length >= 100) return
    const before = text.slice(0, at)
    out.push({
      path,
      at,
      label,
      warn,
      line: before.split('\n').length,
      col: at - before.lastIndexOf('\n'),
      fix,
    })
  }
  const check = (ref, at) => {
    if (!ref || /^(?:#|\/\/|[a-z]+:|\{|\$)/i.test(ref) || localPath(path, ref))
      return
    add(at, 'Ressource introuvable · ' + ref.slice(0, 100))
  }
  if (/\.json$/i.test(path)) {
    try {
      JSON.parse(text)
    } catch (e) {
      add(Number(/position (\d+)/.exec(e.message)?.[1] || 0), 'JSON invalide')
    }
    return out
  }
  const parser = /\.css$/i.test(path)
    ? css
    : /\.html?$/i.test(path)
      ? html
      : js.configure({
          dialect: /tsx$/i.test(path)
            ? 'ts jsx'
            : /ts$/i.test(path)
              ? 'ts'
              : /jsx$/i.test(path)
                ? 'jsx'
                : '',
        })
  const ids = new Set()
  parser.parse(text).iterate({
    enter({ from, to, type, name }) {
      if (out.length >= 100) return false
      if (type.isError) add(from, 'Syntaxe à vérifier')
      if (name === 'PropertyName') {
        const prop = text.slice(from, to)
        if (!prop.startsWith('-') && !CSS.supports(prop, 'initial'))
          add(from, 'Propriété non reconnue · ' + prop, true)
      }
      if (name === 'OpenTag' || name === 'SelfClosingTag') {
        const tag = text.slice(from, to)
        if (/^<img\b/i.test(tag) && !/\salt\s*=/i.test(tag))
          add(from, 'Image sans attribut alt', true, {
            at: from + 4,
            insert: ' alt=""',
          })
        for (const m of tag.matchAll(
          /\s(id|src|href)\s*=\s*["']([^"']+)["']/gi,
        )) {
          if (m[1].toLowerCase() === 'id') {
            if (ids.has(m[2]))
              add(from + m.index, 'Identifiant dupliqué · ' + m[2])
            ids.add(m[2])
          } else check(m[2], from + m.index)
        }
      }
    },
  })
  for (const m of text.matchAll(
    /(?:url\(\s*["']?|(?:\bimport\s*|\bfrom\s*|require\(\s*)["'])([^"'\s)]+)/g,
  )) {
    if (m[0].startsWith('url') || /^[./]/.test(m[1])) check(m[1], m.index)
  }
  return out
}
