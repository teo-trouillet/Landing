const $ = (selector) => document.querySelector(selector)
const menu = $('#menu')
// Each link finishes its own roll even when the pointer leaves early.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
document.querySelectorAll('.nav-roll-link').forEach((link) => {
  const roll = link.querySelector('.nav-roll')
  function playRoll() {
    if (reducedMotion.matches || roll.getAnimations({ subtree: true }).length)
      return
    for (const label of roll.children) {
      label.animate(
        { translate: ['0 0%', '0 -100%'] },
        {
          duration: 340,
          easing: 'cubic-bezier(.22,.75,.25,1)',
        },
      )
    }
  }
  link.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'touch') playRoll()
  })
  link.addEventListener('focus', () => {
    if (link.matches(':focus-visible')) playRoll()
  })
})

function setMenu(open) {
  menu.setAttribute('aria-expanded', open)
}
menu.onclick = () => setMenu(menu.getAttribute('aria-expanded') !== 'true')
document.addEventListener('click', (event) => {
  if (!menu.contains(event.target)) setMenu(false)
})
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    setMenu(false)
    menu.focus()
  }
})

import { EditorState, Compartment } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { basicSetup } from 'codemirror'
import { html } from '@codemirror/lang-html'
import { css } from '@codemirror/lang-css'
import { javascript } from '@codemirror/lang-javascript'
import { skinFor } from './syntax'

const links = [...document.querySelectorAll('.nav-roll-link')]
function updateNav() {
  const selected =
    scrollY + innerHeight >= document.documentElement.scrollHeight - 2
      ? links.at(-1)
      : links
          .filter((link) => $(link.hash).getBoundingClientRect().top <= 100)
          .pop() || links[0]
  links.forEach((link) =>
    link === selected
      ? link.setAttribute('aria-current', 'location')
      : link.removeAttribute('aria-current'),
  )
}
updateNav()
window.addEventListener('scroll', updateNav, { passive: true })
window.addEventListener('resize', updateNav)
const examples = {
  'index.html': [
    html(),
    `<!doctype html>
<html lang="en">
  <head>
    <title>My first site</title>
    <link rel="stylesheet" href="style.css">
  </head>
  <body>
    <h1>Hello, world!</h1>
    <button>Explore Landing</button>
    <script src="main.js"></script>
  </body>
</html>`,
  ],
  'style.css': [
    css(),
    `body {
  background: #edf3ff;
  color: #141928;
  text-align: center;
  padding: 38px 12px;
}
h1 { font: 42px Georgia, serif; }
button {
  background: #204fff;
  color: white;
  padding: 12px 20px;
  border: none;
  border-radius: 6px;
  cursor: pointer;
}`,
  ],
  'main.js': [
    javascript(),
    `const button = document.querySelector("button");
const title = document.querySelector("h1");

button.addEventListener("click", () => {
  title.textContent = "Welcome to Landing!";
});`,
  ],
}
const editor = $('.editor'),
  preview = $('#preview'),
  run = $('#run'),
  feedback = $('#feedback'),
  tabs = document.querySelectorAll('[data-file]')
const skin = new Compartment(),
  skins = [skinFor(false), skinFor(true)]
let dark = false,
  current = 'index.html',
  pending,
  timer
const states = {}
function position(state) {
  const pos = state.selection.main.head,
    line = state.doc.lineAt(pos)
  $('#position').textContent =
    'Ln ' + line.number + ', Col ' + (pos - line.from + 1)
}
for (const [file, [language, doc]] of Object.entries(examples)) {
  states[file] = EditorState.create({
    doc,
    selection: { anchor: file === current ? doc.indexOf('</h1>') : 0 },
    extensions: [
      basicSetup,
      EditorView.lineWrapping,
      language,
      skin.of(skins[0]),
      EditorView.contentAttributes.of({
        'aria-label': 'Edit ' + file,
        spellcheck: 'false',
      }),
      EditorView.updateListener.of((u) => {
        if (u.docChanged || u.selectionSet) position(u.state)
        if (u.docChanged && !preview.hidden) {
          clearTimeout(pending)
          pending = setTimeout(render, 300)
        }
      }),
    ],
  })
}
const view = new EditorView({ parent: $('.code'), state: states[current] })
function openFile(file) {
  states[current] = view.state
  current = file
  tabs.forEach((tab) =>
    tab.setAttribute('aria-pressed', tab.dataset.file === file),
  )
  view.setState(states[file])
  view.dispatch({ effects: skin.reconfigure(skins[+dark]) })
  position(view.state)
}
openFile(current)
tabs.forEach(
  (tab) =>
    (tab.onclick = () => {
      openFile(tab.dataset.file)
      view.focus()
    }),
)
function files() {
  states[current] = view.state
  return Object.fromEntries(
    Object.entries(states).map(([name, state]) => [name, state.doc.toString()]),
  )
}
// Resolve only the two local resources. Execution is confined to an opaque sandbox.
function render() {
  const project = files()
  const template = document.createElement('template')
  template.innerHTML = project['index.html']
  for (const [selector, attr, name, type] of [
    ['link[href]', 'href', 'style.css', 'text/css'],
    ['script[src]', 'src', 'main.js', 'text/javascript'],
  ]) {
    for (const el of template.content.querySelectorAll(selector)) {
      if ([name, './' + name].includes(el.getAttribute(attr)))
        el.setAttribute(
          attr,
          'data:' +
            type +
            ';charset=utf-8,' +
            encodeURIComponent(project[name]),
        )
    }
  }
  preview.srcdoc =
    `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' data:; style-src 'unsafe-inline' data:; img-src data:; base-uri 'none'; form-action 'none'">` +
    template.innerHTML
}
run.onclick = () => {
  clearTimeout(pending)
  preview.hidden = !preview.hidden
  run.setAttribute('aria-pressed', !preview.hidden)
  run.lastChild.textContent = preview.hidden ? 'Live preview' : 'Close preview'
  run
    .querySelector('use')
    .setAttribute('href', preview.hidden ? '#play' : '#close')
  if (preview.hidden) preview.srcdoc = ''
  else render()
  view.requestMeasure()
}
function editorTheme(value) {
  dark = value
  editor.classList.toggle('night', dark)
  $('#demo-mode use').setAttribute('href', dark ? '#sun' : '#moon')
  view.dispatch({ effects: skin.reconfigure(skins[+dark]) })
}
$('#demo-mode').onclick = () => editorTheme(!dark)
function pageTheme(value) {
  document.documentElement.classList.toggle('night', value)
  $('#mode use').setAttribute('href', value ? '#sun' : '#moon')
  $('#mode').lastChild.textContent = value ? ' Light mode' : ' Dark mode'
  editorTheme(value)
}
$('#mode').onclick = () => {
  const next = !document.documentElement.classList.contains('night')
  pageTheme(next)
  try {
    localStorage.setItem('home-night', String(next))
  } catch {}
}
try {
  pageTheme(localStorage.getItem('home-night') === 'true')
} catch {}
$('#copy-file').onclick = async () => {
  clearTimeout(timer)
  try {
    await navigator.clipboard.writeText(view.state.doc.toString())
    feedback.textContent = 'Copied!'
  } catch {
    view.dispatch({ selection: { anchor: 0, head: view.state.doc.length } })
    view.focus()
    feedback.textContent = 'Ctrl/Cmd+C'
  }
  timer = setTimeout(() => (feedback.textContent = ''), 2100)
}
$('#transfer').onclick = () => {
  try {
    const key = 'demo-' + crypto.getRandomValues(new Uint32Array(2)).join('-')
    sessionStorage.setItem(key, JSON.stringify({ files: files(), current }))
    location.assign('app/index.html#' + key)
  } catch {
    feedback.textContent = 'Allow browser storage to continue'
  }
}
const dialog = $('dialog')
const zoom = $('#zoom')
const frame = $('.hero-rectangle')
function resizeEditor(expand) {
  zoom.title = expand ? 'Close editor' : 'Expand editor'
  zoom.setAttribute('aria-label', zoom.title)
  zoom.querySelector('use').setAttribute('href', expand ? '#close' : '#expand')
  frame.style.height = expand ? frame.offsetHeight + 'px' : ''
  ;(expand ? dialog : frame).append(editor)
  if (expand) dialog.showModal()
  view.requestMeasure()
  zoom.focus({ preventScroll: true })
}
zoom.onclick = () => (dialog.open ? dialog.close() : resizeEditor(true))
dialog.onclose = () => resizeEditor(false)
dialog.onclick = (event) => {
  if (event.target === dialog) dialog.close()
}

const choices = document.querySelectorAll('.choices details')
const panels = document.querySelectorAll('.panel')
choices.forEach((choice, index) => {
  choice.querySelector('summary').onclick = (event) => {
    event.preventDefault()
    choices.forEach((other) => (other.open = other === choice))
    panels.forEach((panel, i) => (panel.hidden = i !== index))
  }
})
const swatches = document.querySelectorAll('.swatches button')
swatches.forEach(
  (b) =>
    (b.onclick = () => {
      const target = b.closest('.panel')
      target.style.setProperty('--sample-bg', b.dataset.base)
      target.style.setProperty('--tone', b.style.getPropertyValue('--tone'))
      target.classList.toggle('inverted', b.dataset.dark === 'True')
      target.querySelector('small').textContent = b.title
      swatches.forEach((btn) => btn.setAttribute('aria-pressed', btn === b))
    }),
)
swatches[5].click()
