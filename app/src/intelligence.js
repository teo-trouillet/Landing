import { Prec } from '@codemirror/state'
import { EditorView, keymap, hoverTooltip } from '@codemirror/view'
import {
  snippet,
  completionStatus,
  acceptCompletion,
  hasNextSnippetField,
  nextSnippetField,
} from '@codemirror/autocomplete'
import expand, { extract } from 'emmet'
import { resolve } from './preview'
let api
export function configure(env) {
  api = env
}
export function localPath(from, ref) {
  const clean = ref.split(/[?#]/)[0]
  if (!clean || /^([a-z]+:|\/\/)/i.test(clean)) return
  const base = resolve(from, clean)
  for (const path of [
    base,
    ...['.js', '.ts', '.jsx', '.tsx', '/index.js', '/index.ts'].map(
      (ext) => base + ext,
    ),
  ]) {
    if (api.items().has(path) && !api.items().get(path).dir) return path
  }
}
export function relative(from, to) {
  const a = from.split('/'),
    b = to.split('/')
  a.pop()
  while (a.length && b.length && a[0] === b[0]) {
    a.shift()
    b.shift()
  }
  return (a.length ? '../'.repeat(a.length) : './') + b.join('/')
}
const cache = new WeakMap()
export async function collect(entries, read, accept = () => true) {
  const files = []
  for (const n of entries) {
    if (n.dir || n.binary || !accept(n.path)) continue
    let text = n.text
    if (text === undefined) {
      try {
        const b = n.handle ? await n.handle.getFile() : n.blob
        if (!b || b.size > 5000000) continue
        const old = cache.get(n)
        if (old && old.stamp === (n.handle ? b.lastModified : b))
          text = old.text
        else {
          text = new TextDecoder('utf-8', { fatal: true })
            .decode(await b.arrayBuffer())
            .replace(/\r\n?/g, '\n')
          if (text.includes('\0')) continue
          if (text.length < 200000)
            cache.set(n, { stamp: n.handle ? b.lastModified : b, text })
        }
      } catch {
        continue
      }
    }
    files.push({ path: n.path, text, n })
  }
  return files
}
const indexed = new WeakMap()
async function symbols() {
  const result = []
  for (const { path, n, text } of await api.files((p) =>
    /\.(css|scss|html?|[cm]?[jt]sx?)$/i.test(p),
  )) {
    let prev = indexed.get(n)
    if (prev?.text !== text || prev.path !== path) {
      const values = []
      const add = (m, key, type, detail) =>
        values.push({
          path,
          at: m.index + m[0].indexOf(key),
          namedExport:
            type === 'function' &&
            /\bexport\s+(?:async\s+)?$/.test(
              text.slice(Math.max(0, m.index - 30), m.index),
            ),
          key,
          type,
          detail,
        })
      if (/\.(css|scss|html?)$/i.test(path)) {
        for (const m of text.matchAll(/([.#])([\w-]+)(?=[^{};]*\{)/g))
          add(m, m[2], m[1] === '.' ? 'class' : 'id')
        for (const m of text.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g))
          add(m, m[1], 'variable', m[2].trim())
        for (const m of text.matchAll(/\bid=["']([\w-]+)["']/g))
          add(m, m[1], 'anchor')
      }
      for (const m of text.matchAll(
        /\b(?:function|class|const|let|var)\s+([\w$]+)(\([^)]*\))?/g,
      ))
        add(m, m[1], 'function', m[2])
      prev = { text, path, values }
      indexed.set(n, prev)
    }
    result.push(...prev.values.slice(0, 10000))
  }
  return result
}
function completion(path) {
  return async (context) => {
    const prefix = context.state.sliceDoc(
      Math.max(0, context.pos - 350),
      context.pos,
    )
    const file = prefix.match(
      /(?:\b(?:href|src)\s*=\s*|\b(?:import|from)\s*|\b(?:require|import|url)\(\s*)["']?([^"'()\s<>]*)$/,
    )
    if (file && !file[1].startsWith('#')) {
      const options = []
      for (const [key, n] of api.items()) {
        if (key === path) continue
        let label = relative(path, key) + (n.dir ? '/' : '')
        if (file[1].startsWith('/')) label = '/' + key + (n.dir ? '/' : '')
        else if (
          !file[1].startsWith('.') &&
          !/\b(import|from|require)\b/.test(file[0])
        )
          label = label.replace(/^\.\//, '')
        options.push({ label, type: n.dir ? 'namespace' : 'text', boost: 50 })
      }
      return { from: context.pos - file[1].length, options }
    }
    const type = /\bclass(?:Name)?=["'][^"']*$/.test(prefix)
      ? 'class'
      : /href=["']#[\w-]*$/.test(prefix)
        ? 'anchor'
        : /\bid=["'][\w-]*$/.test(prefix)
          ? 'id'
          : /var\(\s*[\w-]*$/.test(prefix)
            ? 'variable'
            : /\.[jt]sx?$/.test(path)
              ? 'function'
              : ''
    const word = prefix.match(/[\w$-]*$/)[0]
    if (!type && !word && !context.explicit) return null
    const options = api.snippets(path).map((s) => ({
      label: s.key,
      type: 'snippet',
      detail: 'Extrait',
      apply: snippet(s.body),
    }))
    const currentText = type === 'function' ? context.state.doc.toString() : ''
    if (type)
      for (const item of await symbols()) {
        if (context.aborted) return null
        if (
          item.type === type &&
          item.namedExport &&
          item.path !== path &&
          /\.[cm]?[jt]sx?$/.test(item.path) &&
          !currentText.includes('import { ' + item.key + ' }')
        ) {
          const modulePath = relative(path, item.path)
          const header =
            'import { ' +
            item.key +
            ' } from ' +
            JSON.stringify(modulePath) +
            ';\n'
          options.push({
            label: item.key,
            type: 'function',
            detail: 'Importer depuis ' + modulePath,
            boost: 10,
            apply(v, _, from, to) {
              const first = v.state.doc.line(1)
              const start =
                first.text.startsWith('#!') && first.to < from
                  ? first.to + 1
                  : 0
              const changes =
                from === start
                  ? [{ from, to, insert: header + item.key }]
                  : [
                      { from: start, insert: header },
                      { from, to, insert: item.key },
                    ]
              v.dispatch({
                changes,
                selection: { anchor: from + header.length + item.key.length },
              })
            },
          })
        }
        if (item.type === type)
          options.push({
            label: item.key,
            type: type === 'function' ? type : 'variable',
            detail: item.detail || item.path,
            info: item.path,
            boost: 65,
          })
      }
    return options.length
      ? { from: context.pos - word.length, options, validFor: /^[\w$-]*$/ }
      : null
  }
}
function token(state, pos) {
  const line = state.doc.lineAt(pos)
  for (const m of line.text.matchAll(/[\w$./@#%-]+/g)) {
    const from = line.from + m.index,
      to = from + m[0].length
    if (pos >= from && pos <= to) return { value: m[0], from, to }
  }
}
export async function targets(path, state, pos) {
  const t = token(state, pos)
  if (!t) return []
  const p = localPath(path, t.value)
  if (p) return [{ path: p, at: 0 }]
  const key = t.value.split('.').pop().replace(/^#/, '')
  return (await symbols()).filter(
    (s) => s.key === key && (s.path !== path || s.at !== t.from),
  )
}
export function expandAt(path, v, force = false) {
  const { state } = v,
    sel = state.selection.main
  if (!sel.empty || state.readOnly) return false
  if (hasNextSnippetField(state)) return nextSnippetField(v)
  const l = state.doc.lineAt(sel.head),
    start = l.text.slice(0, sel.head - l.from)
  const custom = api
    .snippets(path)
    .find(
      (s) =>
        s.key &&
        start.endsWith(s.key) &&
        !/[\w-]/.test(start.slice(-s.key.length - 1, -s.key.length)),
    )
  if (custom) {
    snippet(custom.body)(v, null, sel.head - custom.key.length, sel.head)
    return true
  }
  const css = /\.s?css$/i.test(path)
  if (css || /\.html?$/i.test(path)) {
    const type = css ? 'stylesheet' : 'markup',
      abbr = extract(start, start.length, { type })
    if (
      abbr &&
      abbr.abbreviation.length <= 200 &&
      !/\*\d{3}|\*.*\*/.test(abbr.abbreviation) &&
      !start.trim().startsWith('<')
    ) {
      try {
        let i = 0
        const code = expand(abbr.abbreviation, {
          type,
          options: {
            'output.indent': ' '.repeat(state.tabSize),
            'output.field': (_, p) => '$' + '{' + ++i + ':' + (p || '') + '}',
          },
        })
        if (code && code !== abbr.abbreviation && code.length < 100000) {
          snippet(code)(v, null, l.from + abbr.start, sel.head)
          return true
        }
      } catch {}
    }
  }
  if (!force && completionStatus(state) === 'active') return acceptCompletion(v)
  return false
}
export function intelligence(path) {
  return [
    EditorStateData(path),
    Prec.highest(
      keymap.of([
        { key: 'Tab', run: (v) => expandAt(path, v) },
        { key: 'Mod-Enter', run: (v) => expandAt(path, v, true) },
      ]),
    ),
    EditorView.domEventHandlers({
      mousedown(e, v) {
        if (!(e.ctrlKey || e.metaKey) || e.button !== 0) return false
        const at = v.posAtCoords(e)
        if (at == null) return false
        e.preventDefault()
        api.follow(path, v.state, at)
        return true
      },
    }),
    hoverTooltip(
      async (v, pos) => {
        const t = token(v.state, pos)
        if (!t || t.value.length < 2) return null
        const match = (await targets(path, v.state, pos))[0]
        if (!match) return null
        return {
          pos: t.from,
          end: t.to,
          create() {
            const dom = document.createElement('div')
            dom.className = 'definition'
            dom.textContent =
              (match.detail || match.key || '') +
              ' · ' +
              match.path +
              '  Ctrl + clic'
            return { dom }
          },
        }
      },
      { hoverTime: 480 },
    ),
  ]
}
import { EditorState } from '@codemirror/state'
function EditorStateData(path) {
  const source = completion(path)
  return EditorState.languageData.of(() => [{ autocomplete: source }])
}
