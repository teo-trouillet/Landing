import { WidgetType, Decoration, ViewPlugin } from '@codemirror/view'
import {
  parse,
  formatHex,
  formatHex8,
  formatRgb,
  formatHsl,
  formatCss,
  converter,
  wcagContrast,
} from 'culori'
export const pattern = () =>
  /#[a-f\d]{3,8}\b|\b(?:rgba?|hsla?|oklch)\([^()\n]{1,100}\)/gi
let open
class Dot extends WidgetType {
  constructor(value, pos) {
    super()
    this.value = value
    this.pos = pos
  }
  eq(other) {
    return this.pos === other.pos && this.value === other.value
  }
  toDOM(view) {
    const el = document.createElement('button')
    el.className = 'colorDot'
    el.title = 'Modifier ' + this.value
    el.style.backgroundColor = this.value
    el.onmousedown = (e) => e.preventDefault()
    el.onclick = () => open(view, this.pos, this.value)
    return el
  }
}
function marks(view) {
  const marks = []
  for (const { from, to } of view.visibleRanges) {
    for (const m of view.state.sliceDoc(from, to).matchAll(pattern())) {
      if (marks.length >= 300) break
      const at = from + m.index
      if (parse(m[0]))
        marks.push(
          Decoration.widget({ widget: new Dot(m[0], at), side: -1 }).range(at),
        )
    }
  }
  return Decoration.set(marks, true)
}
export const colorMarks = ViewPlugin.fromClass(
  class {
    constructor(v) {
      this.decorations = marks(v)
    }
    update(u) {
      if (u.docChanged || u.viewportChanged) this.decorations = marks(u.view)
    }
  },
  { decorations: (v) => v.decorations },
)
export function initColors({ modal, node, panel, button, dialog, note }) {
  open = (view, pos, initial) => {
    const doc = view.state.doc
    if (doc.sliceString(pos, pos + initial.length) !== initial) return
    modal('Couleur · ' + initial)
    const row = node('div', 'toolRow'),
      color = node('input'),
      alpha = node('input'),
      format = node('select'),
      value = node('input'),
      bg = node('input'),
      contrast = node('span'),
      recent = node('div', 'toolRow')
    const list = JSON.parse(localStorage.getItem('recent-colors') || '[]')
    const saved = parse(initial)
    color.type = bg.type = 'color'
    color.value = formatHex(saved)
    bg.value = '#ffffff'
    color.title = 'Couleur'
    bg.title = 'Arrière-plan'
    alpha.type = 'range'
    alpha.title = 'Opacité'
    alpha.min = 0
    alpha.max = 100
    alpha.value = Math.round((saved.alpha ?? 1) * 100)
    for (const label of ['HEX', 'RGB', 'HSL', 'OKLCH'])
      format.add(new Option(label, label))
    format.value = /^rgb/i.test(initial)
      ? 'RGB'
      : /^hsl/i.test(initial)
        ? 'HSL'
        : /^oklch/i.test(initial)
          ? 'OKLCH'
          : 'HEX'
    const preview = node('div', 'colorExample', 'Aa · Landing')
    const refresh = () => {
      const c = { ...parse(color.value), alpha: +alpha.value / 100 }
      value.value = {
        HEX: c.alpha < 1 ? formatHex8 : formatHex,
        RGB: formatRgb,
        HSL: formatHsl,
        OKLCH: (v) => formatCss(converter('oklch')(v)),
      }[format.value](c)
      preview.style.color = value.value
      preview.style.background = bg.value
      const base = parse(bg.value),
        mixed = { mode: 'rgb' }
      for (const k of ['r', 'g', 'b'])
        mixed[k] = base[k] * (1 - c.alpha) + c[k] * c.alpha
      contrast.textContent =
        'Contraste ' + wcagContrast(mixed, base).toFixed(2) + ' : 1'
    }
    color.oninput = alpha.oninput = format.onchange = bg.oninput = refresh
    for (const v of list) {
      const b = button(
        v,
        () => {
          color.value = v
          refresh()
        },
        null,
        'icon',
      )
      b.style.background = v
      recent.append(b)
    }
    row.append(color, alpha, format)
    if (window.EyeDropper)
      row.append(
        button('Pipette', async () => {
          color.value = (await new EyeDropper().open()).sRGBHex
          refresh()
        }),
      )
    value.setAttribute('aria-label', 'Code couleur')
    const check = node('div', 'toolRow')
    check.append('Fond', bg, contrast)
    panel.append(
      row,
      value,
      preview,
      check,
      recent,
      button(
        'Appliquer',
        () => {
          if (view.state.doc !== doc || !view.dom.isConnected)
            return note('Le document a changé.')
          if (!parse(value.value)) return note('Couleur non valide.')
          localStorage.setItem(
            'recent-colors',
            JSON.stringify(
              [...new Set([formatHex(value.value), ...list])].slice(0, 8),
            ),
          )
          dialog.close()
          view.dispatch({
            changes: {
              from: pos,
              to: pos + initial.length,
              insert: value.value,
            },
          })
          view.focus()
        },
        null,
        'primary',
      ),
    )
    refresh()
  }
}
