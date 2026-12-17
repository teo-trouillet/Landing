import { SearchQuery, closeSearchPanel } from '@codemirror/search'
import { Decoration, ViewPlugin, EditorView } from '@codemirror/view'
import { StateEffect } from '@codemirror/state'

const refresh = StateEffect.define()
const hit = Decoration.mark({ class: 'findHit' })
const current = Decoration.mark({ class: 'findCurrent' })
const field = document.querySelector('#fileQuery')
const bar = document.querySelector('#fileSearch')
const count = document.querySelector('#findCount')
const arrows = document.querySelector('#findArrows')
const prev = document.querySelector('#findPrev')
const next = document.querySelector('#findNext')
let target,
  offsets = [],
  index = -1,
  origin = 0,
  pending

// Only render visible hits, even for very frequent search terms.
export const findMarks = ViewPlugin.fromClass(
  class {
    decorations = Decoration.none
    update(u) {
      if (u.docChanged || u.view !== target) {
        this.decorations = Decoration.none
        if (u.docChanged && u.view === target) {
          offsets = []
          index = -1
          clearTimeout(pending)
          pending = setTimeout(() => {
            if (target === u.view) {
              origin = target.state.selection.main.from
              scan(false)
            }
          }, 40)
        }
        return
      }
      if (
        !u.viewportChanged &&
        !u.transactions.some((t) => t.effects.some((e) => e.is(refresh)))
      )
        return
      const marks = []
      let i = 0
      for (const { from, to } of u.view.visibleRanges) {
        let high = offsets.length / 2
        while (i < high) {
          const mid = Math.floor((i + high) / 2)
          if (offsets[2 * mid + 1] <= from) i = mid + 1
          else high = mid
        }
        for (; i * 2 < offsets.length && offsets[i * 2] < to; i++)
          marks.push(
            (i === index ? current : hit).range(
              offsets[i * 2],
              offsets[i * 2 + 1],
            ),
          )
      }
      this.decorations = Decoration.set(marks)
    }
  },
  { decorations: (p) => p.decorations },
)

function showResult(select = true) {
  const total = offsets.length / 2
  count.textContent = field.value ? index + 1 + ' / ' + total : ''
  prev.disabled = next.disabled = !total
  const effects = [refresh.of(null)]
  if (select && index >= 0) {
    const anchor = offsets[2 * index],
      head = offsets[2 * index + 1]
    effects.push(EditorView.scrollIntoView(anchor, { y: 'center' }))
    target.dispatch({ selection: { anchor, head }, effects })
  } else target.dispatch({ effects })
}
function scan(select = true) {
  clearTimeout(pending)
  offsets = []
  index = -1
  if (field.value) {
    const query = new SearchQuery({ search: field.value, literal: true })
    for (const { from, to } of query.getCursor(target.state)) {
      if (index < 0 && from >= origin) index = offsets.length / 2
      offsets.push(from, to)
    }
    if (index < 0 && offsets.length) index = 0
  }
  showResult(select)
}
function step(by) {
  const total = offsets.length / 2
  if (total) {
    index = (index + by + total) % total
    showResult()
  }
  field.focus()
}
export function endFind(focus = false) {
  if (!target) return
  const old = target
  clearTimeout(pending)
  target = null
  offsets = []
  old.dispatch({ effects: refresh.of(null) })
  bar.hidden = arrows.hidden = true
  document.querySelector('#quick').hidden = false
  if (focus) old.focus()
}
export function startFind(editor, path) {
  if (!path) return
  const range = editor.state.selection.main
  if (target !== editor) {
    endFind()
    closeSearchPanel(editor)
    target = editor
    const text = editor.state.sliceDoc(range.from, range.to)
    if (
      !editor.dom.closest('.protectedEnv') &&
      text &&
      text.length < 500 &&
      !text.includes('\n')
    )
      field.value = text
  }
  origin = range.from
  field.setAttribute('aria-label', 'Rechercher dans ' + path)
  document.querySelector('#quick').hidden = true
  bar.hidden = arrows.hidden = false
  scan()
  field.focus()
  field.select()
}
export function findKey(e) {
  if (!target) return false
  if (e.key === 'Escape') endFind(true)
  else if (e.key === 'F3' || (e.target === field && e.key === 'Enter'))
    step(e.shiftKey ? -1 : 1)
  else return false
  e.preventDefault()
  e.stopPropagation()
  return true
}
field.oninput = () => scan()
prev.onclick = () => step(-1)
next.onclick = () => step(1)
document.querySelector('#findExit').onclick = () => endFind(true)
