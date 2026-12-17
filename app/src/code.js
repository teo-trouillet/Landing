import {findMarks} from './header-find'
import { colorMarks } from './colors'
import { intelligence } from './intelligence'
import { basicSetup } from 'codemirror'
import { EditorView, keymap } from '@codemirror/view'
import { EditorState, Compartment } from '@codemirror/state'
import { indentWithTab, undo, redo } from '@codemirror/commands'
import { openSearchPanel, gotoLine } from '@codemirror/search'
import { languages } from '@codemirror/language-data'
import { indentUnit } from '@codemirror/language'
import { LanguageDescription } from '@codemirror/language'
export { EditorView, undo, redo, openSearchPanel, gotoLine }
export const lang = (path) => LanguageDescription.matchFilename(languages, path)
import { skinFor, minimap, guides, rainbow } from './syntax'
const light = skinFor(false),
  night = skinFor(true),
  map = new Compartment()
const indent = new Compartment()
export const tabWidth = () => Number(localStorage.getItem('indent')) || 2
const indentation = () => [
  indentUnit.of(' '.repeat(tabWidth())),
  EditorState.tabSize.of(tabWidth()),
]
const skin = new Compartment(),
  wrap = new Compartment()
export const options = () => [
  indent.reconfigure(indentation()),
  skin.reconfigure(document.body.classList.contains('dark') ? night : light),
  map.reconfigure(minimap()),
  wrap.reconfigure(
    localStorage.getItem('wrap') === 'off' ? [] : EditorView.lineWrapping,
  ),
]
export async function makeState(path, text, changed) {
  const support = await lang(path)
    ?.load()
    .catch(() => null)
  return EditorState.create({
    doc: text,
    extensions: [
      basicSetup,
      findMarks,
      intelligence(path),
      /\.(css|scss|html?|svg|[jt]sx?)$/i.test(path) ? colorMarks : [],
      guides,
      rainbow,
      map.of(minimap()),
      diagnostics(path),
      keymap.of([indentWithTab]),
      indent.of(indentation()),
      support || [],
      skin.of(light),
      wrap.of(EditorView.lineWrapping),
      EditorView.contentAttributes.of({
        'aria-label': 'Éditeur de code',
        spellcheck: 'false',
      }),
      EditorState.phrases.of({
        Find: 'Chercher',
        Replace: 'Remplacer',
        Next: 'Suivant',
        Previous: 'Précédent',
        'Replace all': 'Tout remplacer',
        'Go to line': 'Aller à la ligne',
        'match case': 'Casse',
        'by word': 'Mot entier',
        replace: 'Remplacer',
        'replace all': 'Tout remplacer',
        next: 'Suivant',
        previous: 'Précédent',
        regexp: 'Expression régulière',
      }),
      EditorView.updateListener.of(changed),
    ],
  })
}

// Indications syntaxiques locales, sans exécuter le contenu du document.
import { linter, diagnosticCount, nextDiagnostic } from '@codemirror/lint'
import { ensureSyntaxTree } from '@codemirror/language'
export { diagnosticCount, nextDiagnostic }
function diagnostics(path) {
  if (!/\.(?:[cm]?js|tsx?|jsx|css|json)$/i.test(path)) return []
  return linter(
    ({ state }) => {
      if (state.doc.length > 500000) return []
      const issues = []
      const tree = ensureSyntaxTree(state, state.doc.length, 35)
      tree?.iterate({
        enter(cursor) {
          if (issues.length >= 50) return false
          if (cursor.type.isError) {
            const from = cursor.from,
              to = cursor.to
            issues.push({
              from,
              to,
              severity: 'error',
              message:
                'Syntaxe à vérifier · ligne ' + state.doc.lineAt(from).number,
            })
          }
        },
      })
      if (!issues.length && /\.json$/i.test(path)) {
        try {
          JSON.parse(state.doc.toString())
        } catch (e) {
          const from = Number(/position (\d+)/.exec(e.message)?.[1] || 0)
          issues.push({
            from,
            to: Math.min(from + 1, state.doc.length),
            severity: 'error',
            message: 'JSON invalide · ligne ' + state.doc.lineAt(from).number,
          })
        }
      }
      return issues
    },
    { delay: 400 },
  )
}
