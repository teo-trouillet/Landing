import { EditorView, ViewPlugin, Decoration } from '@codemirror/view'
import {
  syntaxHighlighting,
  HighlightStyle,
  syntaxTree,
} from '@codemirror/language'
import { tags as t } from '@lezer/highlight'
import { showMinimap } from '@replit/codemirror-minimap'
import { indentationMarkers } from '@replit/codemirror-indentation-markers'

const rules = [
  [[t.variableName, t.name], '#202f4d', '#e5ebf7'],
  [[t.propertyName, t.attributeName], '#0b5abd', '#76befe'],
  [
    [t.function(t.variableName), t.function(t.propertyName)],
    '#6d33c3',
    '#c49dff',
  ],
  [[t.className, t.typeName, t.namespace], '#935707', '#f9c86a'],
  [[t.keyword, t.modifier, t.controlKeyword], '#b71a5f', '#ff72a6'],
  [[t.moduleKeyword, t.meta], '#8c33bb', '#d493fc'],
  [[t.tagName, t.labelName], '#bc2b38', '#ff8175'],
  [[t.string, t.attributeValue, t.regexp], '#047350', '#76e1a9'],
  [[t.atom, t.number, t.bool, t.color, t.null], '#b84206', '#f9a362'],
  [[t.punctuation, t.angleBracket], '#596682', '#adbbd5'],
  [[t.operator, t.special(t.variableName)], '#006784', '#59d3e9'],
  [t.comment, '#606e89', '#97a4be'],
]
export function skinFor(dark) {
  return [
    EditorView.theme({}, { dark }),
    syntaxHighlighting(
      HighlightStyle.define(
        rules.map(([tag, light, night]) => ({
          tag,
          color: dark ? night : light,
          fontStyle: tag === t.comment ? 'italic' : 'normal',
        })),
      ),
    ),
  ]
}
export function minimap() {
  return localStorage.getItem('minimap') === 'off'
    ? []
    : showMinimap.of({
        create: () => ({ dom: document.createElement('div') }),
        displayText: 'blocks',
        showOverlay: 'always',
      })
}
export const guides = indentationMarkers({
  colors: {
    light: '#e5e8ef',
    dark: '#30323b',
    activeLight: '#b5c3de',
    activeDark: '#515972',
  },
})
function pairs(view) {
  const marks = []
  for (const { from, to } of view.visibleRanges) {
    let depth = 0
    syntaxTree(view.state).iterate({
      from,
      to,
      enter(n) {
        if (
          n.to - n.from === 1 &&
          /^[(){}[\]]$/.test(n.name) &&
          n.from >= from &&
          n.to <= to
        )
          marks.push(
            Decoration.mark({ class: 'pair-' + (depth % 3) }).range(
              n.from,
              n.to,
            ),
          )
        depth++
      },
      leave() {
        depth--
      },
    })
  }
  return Decoration.set(marks, true)
}
export const rainbow = ViewPlugin.fromClass(
  class {
    constructor(view) {
      this.decorations = pairs(view)
    }
    update(u) {
      if (
        u.docChanged ||
        u.viewportChanged ||
        syntaxTree(u.startState) !== syntaxTree(u.state)
      )
        this.decorations = pairs(u.view)
    }
  },
  { decorations: (v) => v.decorations },
)
