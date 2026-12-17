import { startFind, endFind, findKey } from './header-find'
import './chrome'
import { badge, folderIcon } from './icons'
import { get, set, keys, del, update } from 'idb-keyval'
import { zipSync } from 'fflate'
import {
  createElement as icon,
  House,
  Upload,
  FilePlus2,
  FolderPlus,
  FolderOpen,
  Folder,
  Files,
  File,
  Image,
  Search,
  SearchCode,
  PanelLeft,
  ChevronRight,
  ChevronLeft,
  Download,
  Save,
  Sun,
  Moon,
  RefreshCw,
  Play,
  Expand,
  Minimize,
  X,
  Plus,
  Undo2,
  Redo2,
  Ellipsis,
  Check,
  HardDrive,
  Database,
  CircleHelp,
  Settings2,
  Trash2,
  Pencil,
  WrapText,
  Replace,
  FileArchive,
  RotateCcw,
  Copy,
  ArrowRight,
  FileInput,
  Archive,
  TriangleAlert,
  History,
  Terminal,
  WandSparkles,
} from 'lucide'
import {
  EditorView,
  tabWidth,
  diagnosticCount,
  nextDiagnostic,
  makeState,
  options,
  lang,
  undo,
  redo,
  openSearchPanel,
  gotoLine,
} from './code'
import { render, stopPreview } from './preview'
import './devices'
import { entries } from './zip'
import { installExtensions } from './extensions'
import { Blocks } from 'lucide'
import { choose } from './chooser'

const $ = (s) => document.querySelector(s),
  body = document.body,
  dialog = $('dialog'),
  panel = $('#panel'),
  popup = $('#popup')
const small = () => innerWidth <= 760
const pathName = (p) => p.split('/').pop(),
  parent = (p) => p.slice(0, Math.max(0, p.lastIndexOf('/')))
const join = (p, n) => (p ? p + '/' + n : n)
const ext = (p) => pathName(p).split('.').pop().toLowerCase()
const byName = (a, b) => a.localeCompare(b, 'fr', { numeric: true })
const mime = {
  html: 'text/html',
  css: 'text/css',
  js: 'text/javascript',
  mjs: 'text/javascript',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  ico: 'image/x-icon',
  woff2: 'font/woff2',
}
const image = (p) => mime[ext(p)]?.startsWith('image/') && ext(p) !== 'svg'
let project,
  active = '',
  selected = '',
  tabs = [],
  collapsed = new Set(),
  ticket = 0,
  objectURL,
  timer,
  toastTimer,
  previewTimer
let saving = null,
  error = '',
  entry = ''
const view = new EditorView({ parent: $('#editor') })
const node = (tag, cls = '', text = '') => {
  const n = document.createElement(tag)
  n.className = cls
  n.textContent = text
  return n
}
function note(message) {
  $('#toast').textContent = message
  $('#toast').hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => ($('#toast').hidden = true), 4600)
}
function report(e) {
  if (e.name !== 'AbortError') note(e.message || String(e))
}
const task =
  (fn) =>
  (...args) => {
    try {
      Promise.resolve(fn(...args)).catch(report)
    } catch (e) {
      report(e)
    }
  }
function button(label, fn, symbol, cls = '') {
  const b = node('button', cls)
  b.type = 'button'
  b.title = label
  b.onclick = task(fn)
  if (symbol) b.append(icon(symbol))
  if (cls !== 'icon') b.append(node('span', '', label))
  else b.setAttribute('aria-label', label)
  return b
}
function bind(id, fn, symbol) {
  const b = $('#' + id)
  b.onclick = task(fn)
  if (symbol) b.prepend(icon(symbol))
  if (b.title) b.setAttribute('aria-label', b.title)
}
function menu(anchor, items, event) {
  const rect = anchor.getBoundingClientRect()
  popup.replaceChildren()
  for (const item of items) {
    if (!item) {
      popup.append(node('hr'))
      continue
    }
    const [label, action, symbol, key] = item
    const b = button(
      label,
      () => {
        popup.hidden = true
        return action()
      },
      symbol,
    )
    if (symbol === Trash2) b.classList.add('danger')
    if (key) b.append(node('kbd', '', key))
    popup.append(b)
  }
  popup.onkeydown = (e) => {
    const rows = [...popup.querySelectorAll('button')]
    if (e.key === 'Escape') {
      popup.hidden = true
      anchor.focus()
      e.stopPropagation()
    }
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault()
      rows[
        (rows.indexOf(document.activeElement) +
          (e.key === 'ArrowUp' ? -1 : 1) +
          rows.length) %
          rows.length
      ].focus()
    }
  }
  popup.hidden = false
  popup.style.left =
    Math.max(
      4,
      Math.min(event?.clientX ?? rect.left, innerWidth - popup.offsetWidth - 6),
    ) + 'px'
  popup.style.top =
    Math.max(
      4,
      Math.min(
        event?.clientY ?? rect.bottom + 4,
        innerHeight - popup.offsetHeight - 6,
      ),
    ) + 'px'
  popup.querySelector('button')?.focus({ preventScroll: true })
}
document.addEventListener('pointerdown', (e) => {
  if (!popup.contains(e.target)) popup.hidden = true
})
function modal(title) {
  popup.hidden = true
  $('#dialogTitle').textContent = title
  panel.replaceChildren()
  if (!dialog.open) dialog.showModal()
}
function ask(title, description, value = null, label = 'Valider') {
  return new Promise((resolve) => {
    modal(title)
    const form = node('form'),
      input = node('input'),
      end = node('div', 'formend')
    form.append(node('p', '', description))
    if (value !== null) {
      input.required = true
      input.value = value
      input.autocomplete = 'off'
      input.setAttribute('aria-label', title)
      form.append(input)
    }
    const confirm = node('button', 'primary', label)
    end.append(
      button('Annuler', () => dialog.close(), null, 'outline'),
      confirm,
    )
    form.append(end)
    panel.append(form)
    let result = null
    // A previous dialog can still have a queued close event.
    function closed() {
      if (dialog.open) return
      dialog.removeEventListener('close', closed)
      resolve(result)
    }
    dialog.addEventListener('close', closed)
    form.onsubmit = (e) => {
      e.preventDefault()
      result = value === null ? true : input.value.trim()
      dialog.close()
    }
    if (value !== null) {
      input.focus()
      input.select()
    } else end.firstChild.focus()
  })
}
function help() {
  modal('Utiliser Landing')
  panel.append(
    node(
      'p',
      '',
      'Explorateur · Ctrl C, X ou V pour copier, couper ou coller. F2 pour renommer, Ctrl Z pour annuler. Alt + clic ouvre un onglet temporaire.',
    ),
    node(
      'p',
      '',
      'Ctrl + clic ou F12 pour suivre une définition. Alt + flèches gauche et droite pour revenir et avancer. Tab développe Emmet et les extraits.',
    ),
    node(
      'p',
      '',
      'Alt + Z active le mode zen et Échap le quitte. Ctrl + Maj + M analyse le projet. Ctrl + K prépare une demande à Codex.',
    ),
    node(
      'p',
      '',
      'Dans l’aperçu HTML, activez l’inspecteur près du sélecteur de page puis cliquez sur un élément. Cliquez sur les dimensions pour ajuster la taille et le zoom.',
    ),
    node(
      'p',
      '',
      'Ouvrez un dossier avec Chrome ou Edge sur ordinateur et acceptez l’écriture pour modifier les originaux. Le délai de sauvegarde est réglable dans les préférences. Le bandeau du bas indique la destination.',
    ),
    node(
      'p',
      '',
      'Importer une copie et le dépôt de fichiers depuis le système créent des copies locales dans le navigateur. Exportez régulièrement un ZIP. Supprimer les données du navigateur efface ces projets.',
    ),
    node(
      'p',
      '',
      'Ctrl / ⌘ + S · Enregistrer  —  P · Fichier rapide  —  F · Rechercher et remplacer  —  Maj + F · Rechercher dans le projet  —  B · Explorateur  —  Espace · Compléter  —  G · Ligne',
    ),
    node(
      'p',
      '',
      'Ctrl / ⌘ + Maj + P · Commandes — Alt + Maj + F · Formater — Alt + Page précédente ou suivante · Changer d’onglet. Faites glisser les onglets pour les réordonner.',
    ),
    node(
      'p',
      '',
      'Aperçu HTML, CSS et JavaScript classique avec ressources locales. Exécutez uniquement du code de confiance. Les requêtes réseau et les imports de modules externes sont bloqués. Les autres langages sont éditables sans moteur d’exécution.',
    ),
    node(
      'p',
      '',
      'Textes UTF-8 jusqu’à 5 Mo par fichier. Les dossiers .git et node_modules sont exclus. Les autres fichiers, y compris les fichiers cachés, font partie du ZIP.',
    ),
  )
}
function newProject(name, kind = 'browser', root = null) {
  return {
    name,
    kind,
    root,
    items: new Map(),
    key:
      'landing:' + (crypto.randomUUID?.() || Date.now() + '-' + Math.random()),
    dirty: false,
  }
}
function addNode(p, path, props) {
  p.items.set(path, { ...props, path })
}
function insert(p, path, blob) {
  const parts = path.split('/')
  let base = ''
  for (const part of parts.slice(0, -1)) {
    base = join(base, part)
    if (!p.items.has(base)) addNode(p, base, { dir: true })
  }
  if (p.items.has(path)) throw Error('Nom en double : ' + path)
  addNode(p, path, { blob })
}
function browserProject(name, files) {
  const p = newProject(name)
  for (const [path, file] of Object.entries(files)) insert(p, path, file)
  p.dirty = true
  return p
}
async function scan(root) {
  const p = newProject(root.name, 'folder', root)
  async function visit(handle, path) {
    for await (const h of handle.values()) {
      const key = join(path, h.name),
        dir = h.kind === 'directory'
      if (dir && ['.git', 'node_modules'].includes(h.name)) continue
      if (p.items.size >= 15000)
        throw Error('Ouvrez un sous-dossier de moins de 15 000 éléments.')
      addNode(p, key, { handle: h, dir })
      if (dir) await visit(h, key)
    }
  }
  await visit(root, '')
  return p
}
function content(n) {
  const type = mime[ext(n.path)] || 'text/plain'
  const text =
    (n.bom ? '\uFEFF' : '') +
    (n.crlf ? n.text.replaceAll('\n', '\r\n') : n.text)
  return new Blob([text], { type })
}
async function read(path, p = project) {
  const n = p.items.get(path)
  if (!n || n.dir) return null
  if (n.dirty) return content(n)
  const b = n.handle ? await n.handle.getFile() : n.blob
  return b.slice(0, b.size, mime[ext(path)] || b.type)
}
async function load(n) {
  if (n.text !== undefined || n.binary) return
  if (n.handle) await restoreHistory(n).catch(report)
  const blob = n.handle ? await n.handle.getFile() : n.blob
  n.version = blob.lastModified
  n.size = blob.size
  if (
    /\.(zip|pdf|ttf|otf|woff2?)$/i.test(n.path) ||
    image(n.path) ||
    blob.size > 5000000
  ) {
    n.binary = true
    return
  }
  const bytes = new Uint8Array(await blob.arrayBuffer())
  if (bytes.includes(0)) {
    n.binary = true
    return
  }
  try {
    const s = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    n.bom = bytes[0] === 239 && bytes[1] === 187 && bytes[2] === 191
    n.crlf = s.includes('\r\n')
    n.saved = n.text = s.replace(/\r\n?/g, '\n')
  } catch {
    n.binary = true
  }
}
function pending(p = project) {
  return p && (p.dirty || [...p.items.values()].some((n) => n.dirty))
}
function status() {
  if (!project) return
  const disk = project.kind !== 'browser'
  $('#status').hidden =
    !disk && !project.revision && !pending() && !error && !saving
  const label = error
    ? 'Échec de sauvegarde'
    : saving
      ? 'Enregistrement…'
      : pending()
        ? 'Modifié'
        : disk
          ? 'Sur le disque'
          : 'Enregistré'
  $('#status').replaceChildren(
    icon(error ? TriangleAlert : pending() ? Save : Check),
    node('span', '', label),
  )
  $('#status').classList.toggle('error', !!error)
  $('#status').title = error || label
  $('#mode').replaceChildren(
    icon(disk ? HardDrive : Database),
    node('span', '', disk ? 'Disque local' : 'Navigateur'),
  )
  for (const row of $('#tree').children)
    row.classList.toggle('dirty', !!project.items.get(row.dataset.path)?.dirty)
  for (const t of $('#tabs').children) {
    const dirty = project.items.get(t.dataset.path)?.dirty
    t.classList.toggle('dirty', !!dirty)
    t.lastChild.replaceChildren(dirty ? node('span', '', '●') : icon(X))
  }
}
function changed(n) {
  project.serial = (project.serial || 0) + 1
  if (n) n.dirty = true
  if (project.kind === 'browser') project.dirty = true
  status()
  clearTimeout(timer)
  timer = setTimeout(
    () => flush(),
    Number(localStorage.getItem('save-delay')) || 450,
  )
}
async function currentFile(n) {
  const f = await n.handle.getFile()
  if (f.lastModified !== n.version || f.size !== n.size)
    throw Error(
      n.path +
        ' a changé sur le disque. Téléchargez votre copie puis utilisez « Recharger depuis le disque ».',
    )
  return f
}
async function write(handle, blob) {
  const stream = await handle.createWritable()
  try {
    await stream.write(blob)
    await stream.close()
  } catch (e) {
    await stream.abort().catch(() => {})
    throw e
  }
}
async function persist(p) {
  if (p.kind === 'browser') {
    const items = [...p.items.values()].map((n) => ({
      path: n.path,
      dir: n.dir,
      versions: revisions(n),
      blob: n.dirty ? content(n) : n.blob,
    }))
    const snapshot = new Map([...p.items].map(([path, n]) => [path, n.text]))
    const seq = p.serial
    const record = {
      name: p.name,
      items,
      active,
      tabs: [...tabs],
      stamp: Date.now(),
      revision: crypto.randomUUID?.() || Math.random(),
    }
    let fork = false
    await update(p.key, (previous) => {
      if ((previous?.revision ?? previous?.stamp) !== p.revision) {
        fork = true
        return previous
      }
      return record
    })
    if (fork) {
      const key = 'landing:' + record.revision
      record.name += ' (copie)'
      await set(key, record)
      p.key = key
      p.name = record.name
      tree()
      drawTabs()
      note(
        'Projet modifié ailleurs. Vos changements sont enregistrés dans une copie.',
      )
    }
    p.revision = record.revision
    if (p.serial === seq) p.dirty = false
    for (const entry of items) {
      const n = p.items.get(entry.path)
      if (!n) continue
      n.saved = snapshot.get(entry.path)
      n.versions = entry.versions
      n.blob = entry.blob
      if (n.text === n.saved) n.dirty = false
    }
  } else {
    let failure
    for (const n of p.items.values()) {
      if (!n.dirty) continue
      try {
        await currentFile(n)
        const text = n.text,
          versions = revisions(n)
        await write(n.handle, content(n))
        n.saved = text
        n.versions = versions
        persistHistory(n).catch(report)
        const f = await n.handle.getFile()
        n.version = f.lastModified
        n.size = f.size
        n.dirty = n.text !== text
      } catch (e) {
        failure = e
      }
    }
    if (failure) throw failure
  }
}
async function flush() {
  clearTimeout(timer)
  if (saving) {
    if (!(await saving)) return false
    return flush()
  }
  if (!pending()) {
    error = ''
    status()
    return true
  }
  saving = persist(project)
    .then(() => {
      error = ''
      return true
    })
    .catch((e) => {
      error = e.message || String(e)
      note(error)
      return false
    })
    .finally(() => {
      saving = null
      status()
    })
  status()
  const ok = await saving
  return ok && pending() ? flush() : ok
}
window.addEventListener('beforeunload', (e) => {
  if (pending() || saving) {
    e.preventDefault()
    e.returnValue = ''
  }
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) flush()
})
function download(blob, name) {
  const a = node('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
async function exportFile(path = active) {
  const data = await read(path)
  if (data) download(data, pathName(path))
}
async function saveCopy() {
  if (!active) return note('Ouvrez un fichier pour l’enregistrer.')
  if (!window.showSaveFilePicker) return exportFile()
  const path = active,
    p = project
  try {
    const target = await showSaveFilePicker({ suggestedName: pathName(path) })
    for (const n of p.items.values()) {
      if (n.handle && !n.dir && (await target.isSameEntry(n.handle))) {
        if (n.path === path) return save()
        throw Error(
          'Ce fichier est déjà dans votre projet. Choisissez un autre nom.',
        )
      }
    }
    await write(target, await read(path, p))
    note('Copie enregistrée sur le disque')
  } catch (e) {
    if (e.name === 'SecurityError') return exportFile(path)
    throw e
  }
}
function exportZip() {
  return makeZip()
}
async function makeZip(paths) {
  const p = project,
    out = Object.create(null)
  let total = 0
  note('Préparation de l’archive…')
  for (const [path, n] of p.items) {
    if (paths && !paths.has(path)) {
      let base = parent(path)
      while (base && !paths.has(base)) base = parent(base)
      if (!base) continue
    }
    if (n.dir) {
      out[path + '/'] = new Uint8Array()
      continue
    }
    const blob = await read(path, p)
    total += blob.size
    if (total > 180000000)
      throw Error(
        'Export limité à 180 Mo. Téléchargez les fichiers séparément.',
      )
    out[path] = new Uint8Array(await blob.arrayBuffer())
  }
  download(
    new Blob([zipSync(out, { level: 4 })], { type: 'application/zip' }),
    p.name + (paths ? '-selection' : '') + '.zip',
  )
  note('Archive prête')
}
function problems() {
  const count = diagnosticCount(view.state)
  $('#issues').hidden = !count || $('#editor').hidden
  $('#issues').replaceChildren(
    icon(TriangleAlert),
    node('span', '', String(count)),
  )
}
function position() {
  const state = view.state,
    pos = state.selection.main.head,
    line = state.doc.lineAt(pos)
  $('#position').textContent =
    'Ln ' + line.number + '  Col ' + (pos - line.from + 1)
}
const selection = new Set()
let rangeAnchor = ''
function selectOne(path) {
  selection.clear()
  if (path) selection.add(path)
  rangeAnchor = selected = path
}
function paintSelection() {
  for (const row of $('#tree').children) {
    const on = selection.has(row.dataset.path)
    row.classList.toggle('selected', on)
    if (!row.firstChild.hasAttribute('aria-expanded'))
      row.firstChild.setAttribute('aria-pressed', on)
  }
  $('.heading span').textContent =
    selection.size > 1 ? 'Explorateur · ' + selection.size : 'Explorateur'
}
function selectFile(e, path) {
  if (e.altKey && !tabs.includes(path)) {
    if (temporary && !pins.has(temporary))
      tabs = tabs.filter((k) => k !== temporary)
    temporary = path
  } else if (temporary === path) temporary = ''
  const additive = e.ctrlKey || e.metaKey
  if (!additive && !e.shiftKey) {
    const mouse = e.detail > 0
    return show(path, !mouse).then(() => {
      if (mouse && !small() && active === path) focusRow(path)
      if (small()) body.classList.add('no-side')
    })
  }
  e.preventDefault()

  if (e.shiftKey) {
    const files = Array.from($('#tree').children, (row) => row.dataset.path)
    if (!files.includes(rangeAnchor)) rangeAnchor = path
    const a = files.indexOf(rangeAnchor),
      b = files.indexOf(path)
    if (!additive) selection.clear()
    for (const k of files.slice(Math.min(a, b), Math.max(a, b) + 1))
      selection.add(k)
  } else {
    if (selection.has(path)) selection.delete(path)
    else selection.add(path)
    rangeAnchor = path
  }
  selected = selection.has(path) ? path : [...selection].at(-1) || ''
  paintSelection()
}
function explorerMenu(path, button, event) {
  if (selection.size < 2 || !selection.has(path))
    return fileMenu(path, button, event)
  const paths = new Set(
    Array.from($('#tree').children, (row) => row.dataset.path).filter((k) =>
      selection.has(k),
    ),
  )
  menu(
    button,
    [
      [
        'Exporter les ' + paths.size + ' fichiers en ZIP',
        () => makeZip(paths),
        FileArchive,
      ],
      [
        'Copier les chemins',
        () => navigator.clipboard.writeText([...paths].join('\n')),
        Copy,
      ],
      ...ops.commands([...paths], destination()),
      [
        'Désélectionner',
        () => {
          selectOne('')
          paintSelection()
        },
        X,
      ],
    ],
    event,
  )
}
function tree() {
  const items = project.items
  const root = $('#project')
  root.replaceChildren(
    icon(ChevronRight, { class: 'arrow' + (collapsed.has('') ? '' : ' open') }),
    node('span', '', project.name),
  )
  root.title = project.name
  $('#dropCopy').hidden = !!items.size || collapsed.has('')
  const children = new Map()
  for (const n of items.values()) {
    if (
      hiddenPaths().some(
        (k) =>
          n.path === k ||
          n.path.startsWith(k + '/') ||
          (k.startsWith('*.') && n.path.endsWith(k.slice(1))),
      )
    )
      continue
    const base = parent(n.path)
    if (!children.has(base)) children.set(base, [])
    children.get(base).push(n)
  }
  const fragment = document.createDocumentFragment()
  function branch(base, depth, ancestors) {
    if (collapsed.has(base)) return
    const list = children.get(base) || []
    list.sort(
      (a, b) => Number(!!b.dir) - Number(!!a.dir) || byName(a.path, b.path),
    )
    for (const n of list) {
      const path = n.path,
        row = node('div', 'row')
      row.dataset.path = path
      row.draggable = true
      row.classList.toggle('dirty', !!n.dirty)
      const more = n !== list.at(-1)
      row.style.setProperty('--level', depth)
      if (!more) row.classList.add('last-branch')
      const closed = collapsed.has(path)
      const open = button(pathName(path), (e) =>
        n.dir && !e.shiftKey && !e.ctrlKey && !e.metaKey
          ? toggle(path)
          : selectFile(e, path),
      )
      open.title = path
      if (favorites.has(path)) open.append(icon(Pin, { class: 'favIcon' }))
      if (n.dir) {
        open.prepend(
          icon(ChevronRight, { class: 'arrow' + (closed ? '' : ' open') }),
          folderIcon(path, closed),
        )
        open.setAttribute('aria-expanded', !closed)
      } else open.prepend(badge(path))
      const actions = button(
        'Actions · ' + pathName(path),
        () => explorerMenu(path, actions),
        Ellipsis,
        'icon',
      )
      row.oncontextmenu = (e) => {
        e.preventDefault()
        explorerMenu(path, actions, e)
      }
      row.append(open)
      // Continue only the parent lines that still have siblings below this branch.
      for (const level of ancestors) {
        const line = node('i', 'tree-line')
        line.setAttribute('aria-hidden', 'true')
        line.style.setProperty('--level', level)
        row.append(line)
      }
      row.append(actions)
      fragment.append(row)
      if (n.dir)
        branch(path, depth + 1, more ? [...ancestors, depth] : ancestors)
    }
  }
  branch('', 0, [])
  $('#tree').replaceChildren(fragment)
  paintSelection()
}
function toggle(path) {
  if (collapsed.has(path)) {
    collapsed.delete(path)
    selectOne(path)
  } else {
    collapsed.add(path)
    selectOne(path)
  }
  tree()
  focusRow(path)
}
function focusRow(path) {
  const row = [...$('#tree').children].find((r) => r.dataset.path === path)
  ;(row?.firstChild || $('#project')).focus({ preventScroll: true })
}
function drawTabs() {
  tabs.sort((a, b) => Number(pins.has(b)) - Number(pins.has(a)))
  $('#tabs').replaceChildren(
    ...tabs.map((path) => {
      const tab = node('div', 'tab' + (active === path ? ' active' : ''))
      tab.dataset.path = path
      setupTab(tab, path)
      const open = button(pathName(path), () => show(path))
      open.prepend(badge(path))
      open.title = path
      if (pins.has(path)) open.prepend(icon(Pin))
      tab.classList.toggle('temporary', temporary === path)
      tab.ondblclick = () => {
        if (temporary === path) {
          temporary = ''
          drawTabs()
        } else zen()
      }
      tab.append(
        open,
        button('Fermer ' + path, () => closeTab(path), X, 'icon'),
      )
      tab.oncontextmenu = (e) => {
        e.preventDefault()
        fileMenu(path, tab, e)
      }
      return tab
    }),
  )
  if (project.kind === 'browser' && (project.items.size || project.revision))
    localStorage.setItem(
      'layout:' + project.key,
      JSON.stringify({
        active,
        tabs,
        pins: [...pins],
        favorites: [...favorites],
      }),
    )
  $('#tabs .active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  $('#homeLabel').hidden = !!tabs.length
  $('#pathbar').hidden = !active
  const crumb = $('#crumb')
  crumb.replaceChildren()
  if (active) {
    const parts = active.split('/')
    const reveal = (path) => {
      panelMode(false)
      body.classList.remove('no-side')
      let dir = path
      while (dir) {
        collapsed.delete(dir)
        dir = parent(dir)
      }
      collapsed.delete('')
      selectOne(path)
      tree()
      const row = $('#tree .selected button') || $('#project')
      row.focus({ preventScroll: true })
      row.scrollIntoView({ block: 'nearest' })
    }
    for (const [index, name] of [project.name, ...parts].entries()) {
      const path = parts.slice(0, index).join('/')
      const link = button(name, () => reveal(path))
      if (index === parts.length) link.prepend(badge(active))
      if (index) crumb.append(icon(ChevronRight))
      crumb.append(link)
    }
    crumb.scrollLeft = crumb.scrollWidth
  }
  $('#crumb').title = active
  document.title = (active ? pathName(active) + ' — ' : '') + 'Landing'
  status()
}
function closeTab(path) {
  pins.delete(path)
  const i = tabs.indexOf(path)
  if (i < 0) return
  if (project.items.has(path)) recent = [...recent.slice(-19), path]
  tabs = tabs.filter((p) => p !== path)
  if (active === path) return show(tabs[Math.min(i, tabs.length - 1)] || '')
  drawTabs()
}
function noEditor(message) {
  extensions.context()
  $('#issues').hidden = true
  $('#editor').hidden = true
  $('#placeholder').hidden = false
  $('#placeholder').replaceChildren(
    ...(message ? [node('h2', '', message)] : []),
  )
  $('#indentation').hidden = true
  $('#position').textContent =
    $('#language').textContent =
    $('#encoding').textContent =
      ''
  for (const id of ['#back', '#forward', '#find']) $(id).disabled = true
}
function welcome() {
  noEditor('')
  const start = $('#welcome').content.cloneNode(true)
  if (project.items.size || project.name !== 'Sans titre')
    start.querySelector('h2').textContent = project.name
  start.querySelector('.start-main').append(
    button('Ouvrir un dossier', openFolder, FolderOpen, 'primary'),
    button('Nouveau fichier', () => create(false, ''), FilePlus2, 'outline'),
  )
  const links = start.querySelector('.start-links')
  for (const [label, symbol, action] of [
    ['Projets du navigateur', History, projects],
    ['Importer un ZIP', FileArchive, () => $('#archiveInput').click()],
    ['Palette de commandes', Terminal, () => search(2)],
  ]) {
    const link = button(label, action, symbol)
    link.append(
      symbol === Terminal
        ? node('kbd', '', /Mac/.test(navigator.platform) ? '⌘ ⇧ P' : 'Ctrl ⇧ P')
        : icon(ChevronRight),
    )
    links.append(link)
  }
  $('#placeholder').replaceChildren(start)
}
async function show(path, focus = true) {
  const n = project.items.get(path),
    id = ++ticket
  if (n?.dir) return
  selectOne(path)
  paintSelection()
  if (n) {
    await load(n)
    if (!n.binary && !n.state)
      n.state = await makeState(path, n.text, (u) => {
        if (u.docChanged) {
          if (project.items.get(n.path) !== n) return
          if (temporary === n.path) {
            temporary = ''
            drawTabs()
          }
          n.text = u.state.doc.toString()
          changed(n)
          schedule(n.path)
        }
        if (diagnosticCount(u.startState) !== diagnosticCount(u.state))
          problems()
        if (u.selectionSet || u.docChanged) {
          position()
          extensions.context()
        }
      })
  }
  if (id !== ticket || (n && project.items.get(path) !== n)) return
  endFind()
  const previous = project.items.get(active)
  if (previous?.state) {
    previous.state = view.state
    previous.scroll = view.scrollDOM.scrollTop
  }
  URL.revokeObjectURL(objectURL)
  if (focus) {
    if (small()) body.classList.add('no-side')
    if (innerWidth <= 940) preview(false)
    body.classList.remove('full')
  }
  active = path
  if (n) {
    if (!tabs.includes(path)) tabs.push(path)
    let base = path
    do {
      base = parent(base)
      collapsed.delete(base)
    } while (base)
  }
  tree()
  drawTabs()
  if (!n) return welcome()
  if (n.binary) {
    noEditor(pathName(path))
    if (viewer(path))
      $('#placeholder').append(
        button('Voir le contenu', () => inspectFileAt(path), Scan, 'outline'),
      )
    if (image(path)) {
      const img = node('img'),
        blob = await read(path)
      if (id !== ticket) return
      img.src = objectURL = URL.createObjectURL(blob)
      $('#placeholder').append(img)
    } else
      $('#placeholder').append(
        node(
          'p',
          '',
          'Fichier binaire, encodage incompatible ou taille supérieure à 5 Mo.',
        ),
      )
    $('#placeholder').append(
      button('Télécharger', () => exportFile(path), Download, 'outline'),
    )
    return
  }
  $('#placeholder').hidden = true
  $('#editor').hidden = false
  for (const id of ['#back', '#forward', '#find']) $(id).disabled = false
  view.setState(n.state)
  view.dispatch({ effects: options() })
  view.scrollDOM.scrollTop = n.scroll || 0
  if (focus) view.focus()
  onShow(n)
  position()
  problems()
  extensions.context()
  $('#indentation').hidden = false
  $('#indentation').textContent = tabWidth() + ' espaces'
  $('#language').textContent = lang(path)?.name || 'Texte'
  $('#encoding').textContent = 'UTF-8'
  if (/\.(html?|md|markdown|svg)$/i.test(path) && entry !== path) {
    entry = path
    setEntry()
    schedule()
  }
}
function setEntry() {
  const pages = [...project.items.keys()].filter(
    (k) =>
      /\.(html?|m?js|md|markdown|svg)$/i.test(k) && !project.items.get(k).dir,
  )
  if (!pages.includes(entry))
    entry =
      pages.find((k) => k === 'index.html') ||
      pages.find((k) => /\.html?$/i.test(k)) ||
      pages[0] ||
      ''
  $('#entry').replaceChildren(
    ...pages.map((k) => new Option(k, k, false, k === entry)),
  )
}
const queued = new Set()
function schedule(path = '') {
  queued.add(path)
  clearTimeout(previewTimer)
  if (!body.classList.contains('no-preview'))
    previewTimer = setTimeout(
      task(async () => {
        const edits = [...queued]
        queued.clear()
        if (!(await patchStyles(edits))) await render(entry, read)
      }),
      300,
    )
}
function preview(open) {
  queued.clear()
  body.classList.toggle('no-preview', !open)
  body.classList.remove('full')
  $('#wide').replaceChildren(icon(Expand))
  $('#run').setAttribute('aria-pressed', open)
  clearTimeout(previewTimer)
  if (open) {
    if (small()) body.classList.add('no-side')
    if (/\.m?js$/i.test(active) && !entry.endsWith('.html')) entry = active
    setEntry()
    task(() => render(entry, read))()
  } else stopPreview()
}
async function switchTo(p, initial = [], first = '') {
  if (!(await flush())) return false
  preview(false)
  active = entry = error = ''
  selectOne('')
  resetTools()
  extensions.reset()
  project = p
  recent = []
  $('#refresh').title =
    p.kind === 'browser'
      ? 'Projets du navigateur'
      : 'Actualiser depuis le disque'
  $('#refresh').setAttribute('aria-label', $('#refresh').title)
  $('#refresh').replaceChildren(
    icon(p.kind === 'browser' ? Archive : RefreshCw),
  )
  $('#mkdir').disabled = p.kind === 'files'
  tabs = initial.filter((k) => p.items.has(k) && !p.items.get(k).dir)
  collapsed = new Set(
    [...p.items.values()].filter((n) => n.dir).map((n) => n.path),
  )
  setEntry()
  const keys = [...p.items.keys()].filter((k) => !p.items.get(k).dir)
  const path = keys.includes(first)
    ? first
    : tabs[0] ||
      keys.find((k) => k === 'index.html') ||
      keys.find((k) => !k.startsWith('.') && !image(k)) ||
      keys[0] ||
      ''
  try {
    await show(path, false)
  } catch (e) {
    await show('', false)
    report(e)
  }
  if (small()) body.classList.toggle('no-side', !!path)
  if (p.kind === 'browser') {
    if (p.dirty) changed()
  }
}
async function restore(key) {
  const saved = await get(key)
  if (!saved) return false
  const p = newProject(saved.name)
  p.key = key
  p.revision = saved.revision ?? saved.stamp
  for (const item of saved.items) addNode(p, item.path, item)
  const layout = JSON.parse(localStorage.getItem('layout:' + key) || 'null')
  await switchTo(p, layout?.tabs || saved.tabs, layout?.active || saved.active)
  for (const path of layout?.pins || []) if (tabs.includes(path)) pins.add(path)
  for (const path of layout?.favorites || [])
    if (project.items.has(path)) favorites.add(path)
  tree()
  drawTabs()
  return true
}
async function projects() {
  if (!(await flush())) return
  const saved = await Promise.all(
    (await keys())
      .filter((k) => String(k).startsWith('landing:'))
      .map(async (key) => ({ key, ...(await get(key)) })),
  )
  modal('Projets du navigateur')
  const results = node('div', 'results projects')
  const date = new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
  for (const p of saved.sort((a, b) => b.stamp - a.stamp)) {
    const row = node('div', 'row')
    const files = p.items.filter((item) => !item.dir)
    const first = files[0]?.path || p.items[0]?.path
    const label = p.name === 'Sans titre' && first ? first : p.name
    const open = button(
      label,
      () => {
        dialog.close()
        return restore(p.key)
      },
      Folder,
    )
    const count = files.length + ' fichier' + (files.length > 1 ? 's' : '')
    open.lastChild.append(
      node('small', '', count + ' · ' + date.format(p.stamp)),
    )
    row.append(open)
    if (p.key === project.key) row.append(node('small', 'current', 'Ouvert'))
    if (p.key !== project.key)
      row.append(
        button(
          'Supprimer',
          async () => {
            dialog.close()
            if (
              await ask(
                'Supprimer le projet ?',
                label + ' sera effacé du navigateur.',
                null,
                'Supprimer',
              )
            )
              await del(p.key)
            await projects()
          },
          Trash2,
          'icon',
        ),
      )
    results.append(row)
  }
  if (!saved.length)
    results.append(node('p', '', 'Aucun projet enregistré dans ce navigateur.'))
  panel.append(
    results,
    button(
      'Nouveau projet',
      () => {
        dialog.close()
        setTimeout(task(blank), 0)
      },
      Plus,
      'primary',
    ),
  )
}
async function blank() {
  const name = await ask(
    'Nouveau projet',
    'Projet enregistré dans ce navigateur.',
    'mon-projet',
    'Créer',
  )
  if (name) await switchTo(browserProject(name, {}))
}
async function importCopies(files) {
  if (!files.length) return
  const base = files[0].webkitRelativePath?.split('/')[0]
  const p = newProject(base || 'Fichiers importés')
  for (const f of files) {
    const path = base ? f.webkitRelativePath.slice(base.length + 1) : f.name
    if (/(^|\/)(node_modules|\.git)\//.test(path)) continue
    insert(p, path, f)
  }
  p.dirty = true
  await switchTo(p)
  note('Copies dans le navigateur · exportez le ZIP pour les récupérer.')
}
async function openFolder() {
  if (!window.showDirectoryPicker) {
    if (
      await ask(
        'Importer une copie ?',
        'Ce navigateur ne permet pas l’écriture directe dans un dossier. Les modifications resteront dans le navigateur, avec export en ZIP.',
        null,
        'Choisir un dossier',
      )
    )
      $('#importFolder').click()
    return
  }
  try {
    const root = await showDirectoryPicker({ mode: 'readwrite' })
    note('Lecture du dossier…')
    if ((await switchTo(await scan(root))) === false) return
    note('Dossier local · enregistrement automatique sur le disque')
  } catch (e) {
    if (e.name === 'AbortError') return
    if (
      await ask(
        'Accès au disque indisponible',
        e.message + ' Importer une copie dans le navigateur ?',
        null,
        'Importer',
      )
    )
      $('#importFolder').click()
  }
}
async function openFiles() {
  if (!window.showOpenFilePicker) {
    if (
      await ask(
        'Importer des copies ?',
        'Les originaux resteront inchangés. Vous pourrez télécharger les fichiers modifiés.',
        null,
        'Choisir les fichiers',
      )
    )
      $('#importFiles').click()
    return
  }
  let handles
  try {
    handles = await showOpenFilePicker({ multiple: true })
  } catch (e) {
    if (e.name !== 'AbortError') $('#importFiles').click()
    return
  }
  const p = newProject('Fichiers locaux', 'files')
  // Only an explicit user gesture can grant write access to picked files.
  for (const handle of handles) {
    if ((await handle.queryPermission({ mode: 'readwrite' })) === 'granted')
      continue
    const grant = await ask(
      'Autoriser l’écriture ?',
      handle.name +
        ' sera enregistré automatiquement sur votre disque. Annuler ouvre les fichiers en tant que copies.',
      null,
      'Autoriser',
    )
    if (
      !grant ||
      (await handle
        .requestPermission({ mode: 'readwrite' })
        .catch(() => false)) !== 'granted'
    ) {
      return importCopies(await Promise.all(handles.map((h) => h.getFile())))
    }
  }
  for (const handle of handles) {
    if (p.items.has(handle.name))
      throw Error('Deux fichiers portent le même nom. Ouvrez leur dossier.')
    addNode(p, handle.name, { handle })
  }
  await switchTo(p, [...p.items.keys()])
}
async function refresh() {
  if (project.kind === 'browser') return projects()
  if (!(await flush())) return
  const p =
    project.kind === 'folder'
      ? await scan(project.root)
      : newProject(project.name, 'files')
  if (p.kind === 'files')
    for (const [path, n] of project.items)
      addNode(p, path, { handle: n.handle })
  await switchTo(p, tabs, active)
  note('Fichiers relus sur le disque')
}
function destination() {
  if (project.items.get(selected)?.dir) return selected
  return parent(selected)
}
function validate(name, base) {
  if (
    !name ||
    name === '.' ||
    name === '..' ||
    /[\\/:*?"<>|\x00-\x1f]/.test(name) ||
    ['.git', 'node_modules'].includes(name)
  )
    throw Error('Nom de fichier ou de dossier invalide.')
  if (project.items.has(join(base, name))) throw Error('Ce nom existe déjà.')
}
const directory = (base) =>
  base ? project.items.get(base).handle : project.root
async function fresh(dir, name, folder = false) {
  try {
    await dir.getFileHandle(name)
    throw Error('Ce nom existe déjà sur le disque.')
  } catch (e) {
    if (e.name !== 'NotFoundError') throw e
  }
  return folder
    ? dir.getDirectoryHandle(name, { create: true })
    : dir.getFileHandle(name, { create: true })
}
async function create(dir = false, base = destination()) {
  if (project.kind === 'files') {
    if (dir || !window.showSaveFilePicker)
      return note('Ouvrez un dossier pour créer des éléments dedans.')
    const handle = await showSaveFilePicker({ suggestedName: 'nouveau.txt' })
    if (project.items.has(handle.name))
      throw Error('Ce nom figure déjà dans les fichiers ouverts.')
    addNode(project, handle.name, { handle })
    return show(handle.name)
  }
  const name = await ask(
    dir ? 'Nouveau dossier' : 'Nouveau fichier',
    'Dans ' +
      join(project.name, base) +
      ' · chemins imbriqués et noms séparés par des virgules acceptés',
    dir ? 'dossier' : 'nouveau.html',
    'Créer',
  )
  if (!name) return
  if (name.includes('/') || name.includes(',')) {
    const requests = name.split(',').map((p) => p.trim().split('/'))
    const planned = new Map()
    for (const parts of requests) {
      let dirPath = base
      for (const [index, part] of parts.entries()) {
        const full = join(dirPath, part),
          folder = dir || index !== parts.length - 1
        if (
          !folder ||
          !(project.items.get(full)?.dir || planned.get(full) === true)
        ) {
          validate(part, dirPath)
          if (planned.has(full)) throw Error('Chemin en double')
          planned.set(full, folder)
        }
        dirPath = full
      }
    }
    for (const [key, folder] of planned) {
      const handle = project.root
        ? await fresh(directory(parent(key)), pathName(key), folder)
        : null
      addNode(project, key, {
        dir: folder,
        handle,
        blob: folder || handle ? undefined : new Blob([]),
      })
      collapsed.delete(parent(key))
    }
    changed()
    tree()
    setEntry()
    if (!dir) await show([...planned.keys()].at(-1))
    return
  }
  validate(name, base)
  const path = join(base, name)
  if (project.kind === 'folder') {
    const handle = await fresh(directory(base), name, dir)
    addNode(project, path, { handle, dir })
  } else {
    addNode(project, path, { dir, blob: dir ? undefined : new Blob(['']) })
    changed()
  }
  collapsed.delete(base)
  collapsed.delete('')
  if (dir) {
    selectOne(path)
    tree()
    if (!active) $('#placeholder h2').textContent = project.name
  } else {
    setEntry()
    await show(path)
    schedule()
  }
}
async function reloadFile(path) {
  const n = project.items.get(path)
  if (
    n.dirty &&
    !(await ask(
      'Abandonner les modifications ?',
      'La version du disque remplacera votre texte. Téléchargez une copie avant de continuer si besoin.',
      null,
      'Recharger',
    ))
  )
    return
  const freshNode = { path, handle: n.handle }
  await load(freshNode)
  project.items.set(path, freshNode)
  if (active === path) active = ''
  error = ''
  await show(path)
  schedule()
}
function fileMenu(path, anchor, e) {
  const n = project.items.get(path)
  if (!n) return menu(anchor, createItems(''))
  const list = n.dir
    ? createItems(path)
    : [['Télécharger une copie', () => exportFile(path), Download]]
  if (path === active && !n.binary)
    list.push(['Historique du fichier', historyPanel, History])
  if (n.handle && !n.dir)
    list.push(['Recharger depuis le disque', () => reloadFile(path), RotateCcw])
  list.push([
    'Copier le chemin',
    () => navigator.clipboard.writeText(path),
    Copy,
  ])
  list.push(...ops.commands([path], n.dir ? path : parent(path)))
  if (tabs.includes(path))
    list.push(
      null,
      ['Fermer cet onglet', () => closeTab(path), X],
      ...tabActions(path),
    )
  if (!n.dir)
    list.unshift([
      favorites.has(path) ? 'Retirer des favoris' : 'Ajouter aux favoris',
      () => {
        if (favorites.has(path)) favorites.delete(path)
        else favorites.add(path)
        tree()
        drawTabs()
      },
      Pin,
    ])
  if (active && path !== active)
    list.push([
      'Copier le chemin relatif',
      () => navigator.clipboard.writeText(relative(active, path)),
      Copy,
    ])
  if (viewer(path))
    list.unshift(['Voir le contenu', () => inspectFileAt(path), Scan])
  if (/\.(md|markdown|svg)$/i.test(path))
    list.unshift([
      'Aperçu du fichier',
      async () => {
        await show(path)
        openPreview()
      },
      Play,
    ])
  menu(anchor, list, e)
}
async function save() {
  if (project.kind === 'files') {
    for (const n of project.items.values()) {
      if (
        n.dirty &&
        (await n.handle.requestPermission({ mode: 'readwrite' })) !== 'granted'
      )
        return note('Écriture refusée. Téléchargez votre copie.')
    }
  }
  if (await flush())
    note(
      project.kind === 'browser'
        ? 'Enregistré dans le navigateur'
        : 'Fichiers enregistrés sur le disque',
    )
}
function createItems(base) {
  return [
    ['Nouveau fichier', () => create(false, base), FilePlus2, 'Alt N'],
    ['Nouveau dossier', () => create(true, base), FolderPlus],
  ]
}
function fileItems() {
  return [
    ...createItems(destination()),
    ['Nouveau projet', blank, Plus],
    null,
    ['Ouvrir un dossier', openFolder, FolderOpen],
    ['Ouvrir des fichiers', openFiles, Files],
    ['Importer un ZIP', () => $('#archiveInput').click(), FileArchive],
    [
      'Importer un dossier (copie)',
      () => $('#importFolder').click(),
      FileInput,
    ],
    ['Importer des fichiers (copies)', () => $('#importFiles').click(), Copy],
    ['Projets du navigateur', projects, Database],
    null,
    ['Enregistrer', save, Save, 'Ctrl S'],
    ['Enregistrer une copie sous…', saveCopy, Download],
    ['Exporter le projet en ZIP', exportZip, FileArchive],
    null,
    ['Aide et raccourcis', help, CircleHelp],
  ]
}
function edit(fn) {
  if ($('#editor').hidden) return
  view.focus()
  fn(view)
}
const parsers = {
  js: 'babel',
  mjs: 'babel',
  cjs: 'babel',
  jsx: 'babel',
  ts: 'typescript',
  tsx: 'typescript',
  json: 'json',
  html: 'html',
  htm: 'html',
  vue: 'vue',
  css: 'css',
  scss: 'scss',
  less: 'less',
  md: 'markdown',
}
let formatter
async function formatDocument() {
  const editor = view,
    path = active
  const parser = parsers[ext(path)]
  if (!parser || $('#editor').hidden)
    return note(
      'Formatage disponible pour HTML, CSS, JS, TS, Vue, JSON et Markdown.',
    )
  const n = project.items.get(path),
    doc = editor.state.doc,
    cursor = editor.state.selection.main.head
  if (doc.length > 1000000) return note('Formatage limité à 1 Mo.')
  if (!formatter) {
    formatter = new Promise((ok, fail) => {
      const script = node('script')
      script.src = 'formatter.js'
      script.onload = ok
      script.onerror = () => {
        formatter = null
        fail(Error('Chargement du formateur impossible.'))
      }
      document.head.append(script)
    })
  }
  await formatter
  let result
  try {
    result = await window.formatLanding(
      doc.toString(),
      parser,
      cursor,
      tabWidth(),
    )
  } catch (e) {
    return note(
      'Formatage impossible · ' + e.message.split('\n')[0].slice(0, 170),
    )
  }
  if (
    editor.state.doc !== doc ||
    project.items.get(active) !== n
  )
    return note('Le document a changé. Relancez le formatage.')
  if (result.formatted === doc.toString()) return note('Document déjà formaté')
  replaceText(result.formatted, result.cursorOffset, editor)
  note('Document formaté · Ctrl Z pour annuler')
}
function replaceText(text, pos = 0, editor = view) {
  editor.dispatch({
    changes: { from: 0, to: editor.state.doc.length, insert: text },
    selection: { anchor: Math.max(0, Math.min(text.length, pos)) },
    scrollIntoView: true,
    userEvent: 'input.format',
  })
  editor.focus()
}
function revisions(n) {
  const list = n.versions || []
  if (
    !n.dirty ||
    n.saved === undefined ||
    n.saved === n.text ||
    n.saved.length > 500000
  )
    return list
  let size = 0
  return [{ date: Date.now(), text: n.saved }, ...list]
    .slice(0, 40)
    .filter((v) => (size += v.text.length) <= 3000000)
}
function historyPanel() {
  const n = project.items.get(active)
  if (!n || n.binary) return note('Sélectionnez un fichier texte.')
  modal('Historique du fichier')
  const versions = revisions(n)
  panel.append(
    button(
      'Créer un point de restauration',
      async () => {
        const label = await ask(
          'Point de restauration',
          'Nom de la version',
          'Avant modification',
        )
        if (!label || project.items.get(n.path) !== n) return
        n.versions = [
          { date: Date.now(), label, text: n.text },
          ...(n.versions || []),
        ].slice(0, 40)
        changed()
        await persistHistory(n)
        historyPanel()
      },
      Plus,
      'outline',
    ),
  )
  if (n.handle)
    panel.append(
      button('Comparer au disque', () => diskCompare(n), History, 'outline'),
    )
  panel.append(
    node(
      'p',
      '',
      active + ' · ' + (n.handle ? 'Session en cours' : 'Dans ce navigateur'),
    ),
  )
  if (!versions.length) {
    panel.append(
      node(
        'p',
        '',
        'Aucune version précédente. Les sauvegardes conservent jusqu’à 40 versions des textes de moins de 500 000 caractères.',
      ),
    )
    return
  }
  const select = node('select', 'snapshot'),
    text = node('pre'),
    actions = node('div', 'formend')
  select.setAttribute('aria-label', 'Version précédente')
  versions.forEach((v, i) =>
    select.append(
      new Option(
        (v.label ? v.label + ' · ' : '') +
          new Date(v.date).toLocaleString('fr-FR') +
          ' · ' +
          v.text.length +
          ' caractères',
        i,
      ),
    ),
  )
  const chosen = () => versions[select.selectedIndex].text
  actions.append(
    button(
      'Comparer et restaurer par bloc',
      () =>
        reviewChanges(
          [{ path: n.path, n, text: n.text, after: chosen() }],
          'Restaurer une version',
        ),
      History,
      'outline',
    ),
  )
  select.onchange = () => (text.textContent = chosen() || '(fichier vide)')
  actions.append(
    button(
      'Télécharger',
      () => download(new Blob([chosen()]), pathName(n.path)),
      Download,
      'outline',
    ),
    button(
      'Restaurer',
      async () => {
        const saved = chosen()
        if (
          n.handle &&
          !(await ask(
            'Restaurer cette version ?',
            n.path + ' sera modifié sur le disque.',
            null,
            'Restaurer',
          ))
        )
          return
        if (project.items.get(active) !== n) return
        dialog.close()
        replaceText(saved)
      },
      RotateCcw,
      'primary',
    ),
  )
  panel.append(select, text, actions)
  select.onchange()
}
function preferences() {
  modal('Préférences')
  const remember = node('input')
  remember.type = 'checkbox'
  remember.checked = localStorage.getItem('keep-disk') === 'on'
  const label = node(
    'label',
    'pref',
    'Conserver les versions locales sur cet appareil',
  )
  remember.onchange = () =>
    localStorage.setItem('keep-disk', remember.checked ? 'on' : 'off')
  label.append(remember)
  panel.append(
    label,
    button(
      'Effacer les sauvegardes locales de l’historique',
      purgeDisk,
      Trash2,
      'outline',
    ),
  )
  function pref(label, choices, value, fn) {
    const row = node('label', 'pref', label),
      select = node('select')
    for (const [key, name] of choices)
      select.append(new Option(name, key, false, String(value) === String(key)))
    select.onchange = () => fn(select.value)
    row.append(select)
    panel.append(row)
  }
  pref(
    'Thème',
    [
      ['light', 'Clair'],
      ['dark', 'Sombre'],
    ],
    body.classList.contains('dark') ? 'dark' : 'light',
    changeTheme,
  )
  pref(
    'Taille du code',
    Array.from({ length: 16 }, (_, i) => [11 + i, 11 + i + ' px']),
    localStorage.getItem('font-size') || 14,
    (v) => {
      localStorage.setItem('font-size', v)
      font(0)
    },
  )
  pref(
    'Indentation',
    [
      [2, '2 espaces'],
      [4, '4 espaces'],
      [8, '8 espaces'],
    ],
    tabWidth(),
    (v) => {
      localStorage.setItem('indent', v)
      $('#indentation').textContent = v + ' espaces'
      view.dispatch({ effects: options() })
    },
  )
  pref(
    'Retour à la ligne',
    [
      ['on', 'Activé'],
      ['off', 'Désactivé'],
    ],
    localStorage.getItem('wrap') || 'on',
    (v) => {
      localStorage.setItem('wrap', v)
      view.dispatch({ effects: options() })
    },
  )
  for (const [name, label] of [
    ['ligatures', 'Ligatures'],
    ['minimap', 'Minicarte'],
  ]) {
    pref(
      label,
      [
        ['on', 'Oui'],
        ['off', 'Non'],
      ],
      localStorage.getItem(name) || 'on',
      (v) => {
        localStorage.setItem(name, v)
        body.classList.toggle(
          'no-ligatures',
          localStorage.getItem('ligatures') === 'off',
        )
        view.dispatch({ effects: options() })
        view.requestMeasure()
      },
    )
  }
  pref(
    'Sauvegarde automatique',
    [
      [450, 'Après 0,45 s'],
      [1000, 'Après 1 s'],
      [2000, 'Après 2 s'],
    ],
    localStorage.getItem('save-delay') || 450,
    (v) => localStorage.setItem('save-delay', v),
  )
  panel.append(node('p', 'hint', 'Ces réglages restent dans ce navigateur.'))
}
function editItems() {
  return [
    ...advancedItems(),
    ['Annuler', () => edit(undo), Undo2, 'Ctrl Z'],
    ['Rétablir', () => edit(redo), Redo2, 'Ctrl Y'],
    ['Formater le document', formatDocument, WandSparkles, 'Alt ⇧ F'],
    ['Historique du fichier', historyPanel, History],
    ['Rechercher dans le fichier', findInFile, Search, 'Ctrl F'],
    ['Chercher / remplacer', replaceInFile, Replace, 'Ctrl H'],
    ['Aller à la ligne', () => edit(gotoLine), ArrowRight, 'Ctrl G'],
    ['Recherche globale', () => search(1), SearchCode, 'Ctrl ⇧ F'],
  ]
}
function search(mode = 0) {
  if (mode === 1) return projectSearch()
  const commands = [
    ...editItems(),
    ...fileItems(),
    ...displayItems(),
    ['Fermer cet onglet', () => closeTab(active), X],
    ['Rouvrir le dernier onglet', reopen, RotateCcw],
  ]
  choose(mode, {
    modal,
    panel,
    node,
    button,
    commands,
    project,
    read,
    badge,
    open: async (path, pos, match) => {
      await show(path)
      if (
        pos === undefined ||
        project.items.get(path)?.binary ||
        active !== path
      )
        return
      if (view.state.doc.sliceString(pos, pos + match.length) !== match)
        return note('Le texte a changé depuis la recherche.')
      view.dispatch({
        selection: { anchor: pos, head: pos + match.length },
        effects: EditorView.scrollIntoView(pos, { y: 'center' }),
      })
      view.focus()
    },
  })
}
let recent = [],
  dragged = ''
function reopen() {
  while (recent.length) {
    const path = recent.pop()
    if (project.items.has(path) && !tabs.includes(path)) return show(path)
  }
  note('Aucun onglet à rouvrir')
}
function setupTab(tab, path) {
  tab.draggable = true
  tab.onauxclick = (e) => {
    if (e.button === 1) task(() => closeTab(path))()
  }
  tab.ondragstart = (e) => {
    dragged = path
    e.dataTransfer.setData('application/x-landing-tab', path)
    e.dataTransfer.effectAllowed = 'move'
    tab.classList.add('dragging')
  }
  tab.ondragover = (e) => {
    if (dragged) {
      e.preventDefault()
      tab.classList.add('target')
    }
  }
  tab.ondragleave = () => tab.classList.remove('target')
  tab.ondragend = () => {
    dragged = ''
    for (const t of $('#tabs').children)
      t.classList.remove('dragging', 'target')
  }
  tab.ondrop = (e) => {
    if (!dragged) return
    e.preventDefault()
    const to = tabs.indexOf(path),
      from = tabs.indexOf(dragged)
    if (from >= 0 && to >= 0) tabs.splice(to, 0, ...tabs.splice(from, 1))
    dragged = ''
    drawTabs()
  }
}
function nextTab(delta) {
  if (tabs.length)
    return show(
      tabs[(tabs.indexOf(active) + tabs.length + delta) % tabs.length],
    )
}
$('#tabs').addEventListener(
  'wheel',
  (e) => {
    if (
      Math.abs(e.deltaY) > Math.abs(e.deltaX) &&
      $('#tabs').scrollWidth > $('#tabs').clientWidth
    ) {
      e.preventDefault()
      $('#tabs').scrollLeft += e.deltaY
    }
  },
  { passive: false },
)
function panelMode(open) {
  body.classList.toggle('show-extensions', open)
  $('#extensionsPanel').hidden = !open
  $('#compactExtensions').setAttribute('aria-pressed', open)
}
function toggleExtensions() {
  const open =
    !body.classList.contains('show-extensions') ||
    body.classList.contains('no-side')
  body.classList.remove('no-side', 'full')
  panelMode(open)
  extensions.context()
}
function toggleSide() {
  if (body.classList.contains('show-extensions')) {
    panelMode(false)
    body.classList.remove('no-side', 'full')
    return
  }
  body.classList.remove('full')
  body.classList.toggle('no-side')
}
function togglePreview() {
  preview(body.classList.contains('no-preview'))
}
function theme() {
  const dark = ['dark', 'ocean', 'forest', 'plum'].includes(
    localStorage.getItem('landing-theme'),
  )
  body.classList.toggle('dark', dark)
  $('#theme').replaceChildren(icon(dark ? Sun : Moon))
  view.dispatch({ effects: options() })
}
function changeTheme() {
  localStorage.setItem(
    'landing-theme',
    body.classList.contains('dark') ? 'light' : 'dark',
  )
  theme()
}
function font(delta) {
  const size = Math.max(
    11,
    Math.min(26, Number(localStorage.getItem('font-size') || 14) + delta),
  )
  localStorage.setItem('font-size', size)
  body.style.setProperty('--size', size + 'px')
  view.requestMeasure()
}
function displayItems() {
  return [
    ['Préférences', preferences, Settings2],
    ['Mode zen', zen, Expand, 'Alt Z'],
    ['Onglets ouverts', findTab, Files],
    ['Explorateur', toggleSide, PanelLeft, 'Ctrl B'],
    ['Extensions', toggleExtensions, Blocks, 'Ctrl ⇧ X'],
    ['Aperçu', togglePreview, Play],
    [
      'Retour à la ligne',
      () => {
        localStorage.setItem(
          'wrap',
          localStorage.getItem('wrap') === 'off' ? 'on' : 'off',
        )
        view.dispatch({ effects: options() })
      },
      WrapText,
    ],
    ['Agrandir le texte', () => font(1), Plus],
    ['Réduire le texte', () => font(-1), Settings2],
    ['Changer de thème', changeTheme, Moon],
    ['Aide et raccourcis', help, CircleHelp],
  ]
}
$('#homeLabel').prepend(icon(House))
bind('dropCopy', () => $('#importFiles').click(), Upload)
bind('cancel', () => dialog.close(), X)
bind('file', (e) => menu(e.currentTarget, fileItems()))
bind('edit', (e) =>
  menu(e.currentTarget, [
    ...editItems(),
    ['Commandes', () => search(2), Terminal, 'Ctrl ⇧ P'],
    ...(innerWidth <= 760 ? displayItems() : []),
  ]),
)
const extensions = installExtensions({
  reviewCodex,
  sensitive,
  mention: toCodex,
  paths: () =>
    [...project.items.keys()].filter(
      (k) => !project.items.get(k).dir && !sensitive(k),
    ),
  view,
  current: () =>
    active && !project?.items.get(active)?.binary
      ? project?.items.get(active)
      : null,
  modal,
  panel,
  dialog,
  button,
  note,
})
bind('compactExtensions', toggleExtensions, Blocks)
bind('versions', historyPanel, History)
bind('position', () => edit(gotoLine))
bind('indentation', preferences)
bind('format', formatDocument, WandSparkles)
bind('display', (e) => menu(e.currentTarget, displayItems()))
bind('quick', () => search(), Search)
bind('filter', () => search(1), Search)
bind('save', save, Save)
bind('status', save)
bind('mode', help)
bind('theme', changeTheme)
bind('run', togglePreview, Play)
bind('folder', openFolder, FolderOpen)
bind('files', openFiles, Files)
bind('project', () => toggle(''))
bind('add', () => create(), FilePlus2)
bind('mkdir', () => create(true), FolderPlus)
bind('plus', () => create(), Plus)
bind(
  'more',
  (e) =>
    menu(e.currentTarget, [
      ...createItems(''),
      ...ops.commands([], ''),
      ['Replier les dossiers', collapseAll, Folder],
      ['Fichiers favoris', favoriteList, Pin],
      ['Masquer des chemins', hidePaths, FolderTree],
      ['Exporter le projet en ZIP', exportZip, FileArchive],
      ['Projets du navigateur', projects, Database],
    ]),
  Ellipsis,
)
bind('actions', (e) => fileMenu(active, e.currentTarget), Ellipsis)
bind('refresh', refresh, RefreshCw)
bind('sidebar', toggleSide, PanelLeft)
bind('back', () => edit(undo), Undo2)
bind('forward', () => edit(redo), Redo2)
bind('find', findInFile, Search)
for (const [id, symbol] of [
  ['findPrev', ChevronLeft],
  ['findNext', ChevronRight],
  ['findExit', X],
]) {
  const b = $('#' + id)
  b.append(icon(symbol))
  b.setAttribute('aria-label', b.title)
}
$('#fileSearch').prepend(icon(Search))
let restoreSide = false
matchMedia('(max-width:760px)').addEventListener('change', (e) => {
  if (e.matches && !$('#fileSearch').hidden && !body.classList.contains('no-side')) {
    restoreSide = true
    body.classList.add('no-side')
  } else if (!e.matches && restoreSide) {
    restoreSide = false
    body.classList.remove('no-side')
  }
})
function findInFile() {
  if (!active || $('#editor').hidden) return note('Ouvrez un fichier texte.')
  body.classList.remove('full', 'zen')
  if (small()) body.classList.add('no-side')
  if (innerWidth <= 940 && !body.classList.contains('no-preview'))
    preview(false)
  startFind(view, active)
}
function replaceInFile() {
  endFind()
  edit(openSearchPanel)
}
bind('help', help, CircleHelp)
bind('reload', () => render(entry, read), RefreshCw)
bind(
  'wide',
  () =>
    $('#wide').replaceChildren(
      icon(body.classList.toggle('full') ? Minimize : Expand),
    ),
  Expand,
)
bind('hide', () => preview(false), X)
$('#entry').onchange = task((e) => {
  entry = e.target.value
  return render(entry, read)
})
$('#shade').onclick = () => body.classList.add('no-side')
bind('issues', () => edit(nextDiagnostic))
$('#archiveInput').onchange = task(async (e) => {
  const file = e.target.files[0]
  e.target.value = ''
  if (!file) return
  const p = newProject(file.name.replace(/\.zip$/i, '') || 'Archive')
  for (const [path, item] of await entries(file)) addNode(p, path, item)
  p.dirty = true
  if ((await switchTo(p)) !== false)
    note('ZIP importé dans un nouveau projet du navigateur')
})
for (const input of document.querySelectorAll('#importFiles,#importFolder')) {
  input.onchange = task(() => {
    const files = Array.from(input.files)
    input.value = ''
    return importCopies(files)
  })
}
for (const side of ['left', 'right']) {
  const bar = $('#' + side + 'Handle')
  const pane = $(side === 'left' ? 'aside' : '#preview')
  bar.tabIndex = 0
  bar.setAttribute('role', 'separator')
  bar.setAttribute('aria-orientation', 'vertical')
  bar.setAttribute(
    'aria-label',
    side === 'left' ? 'Largeur du volet gauche' : 'Largeur de l’aperçu',
  )
  function resize(size) {
    const other = $(side === 'left' ? '#preview' : 'aside').offsetWidth
    const width = Math.max(
      side === 'left' ? 192 : 270,
      Math.min(innerWidth - other - 310, size),
    )
    body.style.setProperty('--' + side, width + 'px')
    localStorage.setItem('width-' + side, width + 'px')
  }
  bar.onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return
    e.preventDefault()
    resize(
      pane.offsetWidth +
        (e.key === 'ArrowRight' ? 16 : -16) * (side === 'left' ? 1 : -1),
    )
  }
  bar.onpointerdown = (e) => {
    bar.setPointerCapture(e.pointerId)
    bar.onpointermove = (event) =>
      resize(side === 'left' ? event.clientX : innerWidth - event.clientX)
    bar.onlostpointercapture = () => (bar.onpointermove = null)
  }
}
document.addEventListener(
  'keydown',
  (e) => {
    if (!dialog.open && popup.hidden && findKey(e)) return
    if (e.key === 'Escape') {
      if (!dialog.open && popup.hidden) body.classList.remove('zen')
      popup.hidden = true
      if (small()) body.classList.add('no-side')
      body.classList.remove('full')
    }
    if (dialog.open) return
    if (ops.keys(e) || extraKeys(e)) return
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'x') {
      e.preventDefault()
      toggleExtensions()
      return
    }
    if (e.target.closest('#extensionsPanel')) return
    let fn
    if (e.ctrlKey || e.metaKey)
      fn = {
        s: save,
        p: () => search(e.shiftKey ? 2 : 0),
        b: toggleSide,
        f: () => (e.shiftKey ? search(1) : findInFile()),
        h: replaceInFile,
        g: () => edit(gotoLine),
      }[e.key.toLowerCase()]
    if (e.altKey && e.key.toLowerCase() === 'n') fn = () => create()
    if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'f')
      fn = formatDocument
    if (e.altKey && e.key === 'PageUp') fn = () => nextTab(-1)
    if (e.altKey && e.key === 'PageDown') fn = () => nextTab(1)
    if (fn) {
      e.preventDefault()
      e.stopPropagation()
      task(fn)()
    }
  },
  true,
)
window.addEventListener('dragover', (e) => {
  if (e.dataTransfer.types.includes('Files')) e.preventDefault()
})
window.addEventListener(
  'drop',
  task(async (e) => {
    if (!e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    const entries = [...e.dataTransfer.items]
      .map((i) => i.webkitGetAsEntry?.())
      .filter(Boolean)
    if (!entries.length) return importCopies([...e.dataTransfer.files])
    const p = newProject(
      entries.length === 1 && entries[0].isDirectory
        ? entries[0].name
        : 'Fichiers importés',
    )
    async function visit(item, base) {
      const path = join(base, item.name)
      if (item.isFile)
        return insert(
          p,
          path,
          await new Promise((ok, fail) => item.file(ok, fail)),
        )
      if (['node_modules', '.git'].includes(item.name)) return
      const reader = item.createReader()
      const folder = entries.length === 1 && entries[0] === item ? '' : path
      if (folder) addNode(p, folder, { dir: true })
      while (true) {
        const list = await new Promise((ok, fail) =>
          reader.readEntries(ok, fail),
        )
        if (!list.length) break
        for (const child of list) await visit(child, folder)
      }
    }
    for (const item of entries) await visit(item, '')
    p.dirty = true
    await switchTo(p)
    note('Copie importée dans le navigateur')
  }),
)
async function start() {
  body.classList.toggle(
    'no-ligatures',
    localStorage.getItem('ligatures') === 'off',
  )
  theme()
  font(0)
  for (const side of ['left', 'right']) {
    const width = localStorage.getItem('width-' + side)
    if (width) body.style.setProperty('--' + side, width)
  }
  // Single-use handoff from the homepage in the same browser tab.
  const key = location.hash.slice(1)
  if (/^demo-\d+-\d+$/.test(key)) {
    try {
      const data = JSON.parse(sessionStorage.getItem(key))
      const names = ['index.html', 'style.css', 'main.js']
      if (
        data &&
        names.every((name) => typeof data.files?.[name] === 'string')
      ) {
        const blobs = Object.fromEntries(
          names.map((name) => [name, new Blob([data.files[name]])]),
        )
        await switchTo(
          browserProject('Landing Demo', blobs),
          names,
          data.current,
        )
        sessionStorage.removeItem(key)
        history.replaceState(null, '', location.pathname + location.search)
        return
      }
    } catch (e) {
      report(e)
    }
  }
  await switchTo(newProject('Sans titre'))
  if (small()) body.classList.add('no-side')
}
// Re-read a clean open document when another editor changes it.
let checking = false
async function watch() {
  const n = project?.items.get(active)
  if (
    checking ||
    document.hidden ||
    !n?.handle ||
    n.binary ||
    n.dirty ||
    saving ||
    dialog.open
  )
    return
  checking = true
  try {
    const f = await n.handle.getFile()
    if (f.lastModified === n.version && f.size === n.size) return
    const updated = { handle: n.handle, path: n.path }
    await load(updated)
    if (
      project.items.get(active) !== n ||
      n.dirty ||
      saving ||
      updated.version === n.version
    )
      return
    updated.versions = [
      { date: Date.now(), text: n.text, label: 'Avant actualisation' },
      ...(n.versions || []),
    ].slice(0, 40)
    project.items.set(active, updated)
    active = ''
    await show(n.path, false)
    schedule()
    note(n.path + ' actualisé depuis le disque')
  } catch {
    /* Une suppression ou un retrait d’accès sera signalé à la prochaine sauvegarde. */
  } finally {
    checking = false
  }
}
setInterval(watch, 1800)

import { installOperations } from './operations'
import {
  Pin,
  CodeXml,
  Palette,
  Scan,
  PanelBottom,
  FolderTree,
} from 'lucide'
import { relink } from './links'
function collapseAll() {
  collapsed = new Set(
    [...project.items.keys()].filter((k) => project.items.get(k).dir),
  )
  tree()
}
const ops = installOperations({
  getProject: () => project,
  read,
  flush,
  write,
  fresh,
  parent,
  pathName,
  join,
  validate,
  ask,
  note,
  task,
  refresh: async (changes, made) => {
    const map = (path) =>
      changes.find((i) => i.src === path)?.to ??
      (project.items.has(path) ? path : '')
    const target = map(active)
    if (!project.items.has(active)) active = ''
    for (const set of [favorites, pins]) {
      const next = [...set].map(map).filter(Boolean)
      set.clear()
      for (const item of next) set.add(item)
    }
    tabs = tabs.map(map).filter(Boolean)
    entry = map(entry)
    for (const n of made) collapsed.delete(parent(n.path))
    collapsed.delete('')
    if (project.kind === 'browser') changed()
    setEntry()
    await show(target || tabs[0] || '', false)
    tree()
    schedule()
    const next = made.at(-1)?.path || active
    selectOne(next)
    paintSelection()
    focusRow(next)
    if (changes.some((i) => i.src && i.to)) {
      const p = project
      const plans = relink(
        await filesIndex((path) =>
          /\.(?:html?|css|scss|[cm]?[jt]sx?)$/i.test(path),
        ),
        changes,
        p.items,
      )
      if (plans.length && p === project)
        reviewChanges(plans, 'Mettre à jour les chemins après déplacement')
    }
  },
  menu,
  button,
  modal,
  panel,
  dialog,
  selected: () => [...selection],
  selectAll: () => {
    selection.clear()
    for (const row of $('#tree').children)
      if (!project.items.get(row.dataset.path).dir)
        selection.add(row.dataset.path)
    paintSelection()
  },
  destination,
  create,
  show,
  attach: (paths) => toCodex(paths),
  find: (base) => projectSearch(base),
  trash: Trash2,
  node,
  expand: (path) => {
    if (collapsed.delete(path)) tree()
  },
})

import {
  collect,
  configure,
  targets,
  expandAt,
  localPath,
  relative,
} from './intelligence'
import { searchUI } from './search'
import { comparison } from './review'
import { diffLines } from 'diff'
const filesIndex = (accept) =>
  collect([...project.items.values()], read, accept)
let past = [],
  future = [],
  batchUndo = []
function locationOf(path = active, state = view.state) {
  return { path, at: state.selection.main.head }
}
async function go(path, at = 0, len = 0, remember = true) {
  if (!project.items.has(path)) return note('Chemin introuvable.')
  if (remember && active) {
    past.push(locationOf())
    future = []
  }
  await show(path)
  if ($('#editor').hidden || active !== path) return
  const from = Math.max(0, Math.min(at, view.state.doc.length))
  view.dispatch({
    selection: {
      anchor: from,
      head: Math.min(from + len, view.state.doc.length),
    },
    scrollIntoView: true,
  })
  view.focus()
}
function travel(back) {
  const [a, b] = back ? [past, future] : [future, past]
  const next = a.pop()
  if (next) {
    b.push(locationOf())
    return go(next.path, next.at, 0, false)
  }
}
async function follow(path, state, pos) {
  const found = await targets(path, state, pos)
  if (!found.length) return note('Définition introuvable.')
  if (found.length === 1) return go(found[0].path, found[0].at)
  modal('Définitions')
  for (const match of found)
    panel.append(
      button(match.path + ' · ' + match.key, () => {
        dialog.close()
        return go(match.path, match.at)
      }),
    )
}
configure({
  items: () => project.items,
  files: filesIndex,
  snippets: forLanguage,
  follow: task(follow),
})
function projectSearch(base = '', q = '') {
  searchUI(
    {
      modal,
      panel,
      node,
      button,
      dialog,
      files: filesIndex,
      goto: go,
      review: reviewChanges,
    },
    base,
    q,
  )
}
async function applyBatch(entries) {
  if (!entries.length) return
  const p = project
  for (const e of entries) {
    const n = p.items.get(e.path)
    if (!n || n !== e.n) throw Error('Projet ou fichier modifié · ' + e.path)
    await load(n)
    if (n.handle) await currentFile(n)
    if (n.binary || n.text !== e.text)
      throw Error('Contenu modifié · ' + e.path)
  }
  if (
    p !== project ||
    entries.some(
      (e) => e.n.text !== e.text || project.items.get(e.path) !== e.n,
    )
  )
    throw Error('Modification simultanée. Relancez la comparaison.')
  for (const { n, path, after } of entries) {
    if (path === active) replaceText(after)
    else {
      n.text = after
      n.state = null
      changed(n)
    }
  }
  batchUndo = entries.map((e) => ({ ...e, text: e.after, after: e.text }))
  schedule()
  dialog.close()
  if (await flush())
    note(
      entries.length +
        ' fichier(s) modifié(s) · annulation disponible dans Édition',
    )
}
function reviewChanges(entries, title) {
  modal(title)
  const wrap = node('div', 'wideTool'),
    rows = node('div', 'groupResults'),
    foot = node('div', 'toolRow')
  panel.append(wrap)
  wrap.append(foot, rows)
  const plans = []
  for (const e of entries) {
    if (e.text === e.after) continue
    const parts = diffLines(e.text, e.after, { timeout: 160 }) || [
      { removed: true, value: e.text },
      { added: true, value: e.after },
    ]
    const groups = []
    let line = 1,
      change
    const section = node('details')
    section.open = true
    section.append(node('summary', '', e.path))
    rows.append(section)
    for (const part of parts) {
      if (!part.added && !part.removed) {
        groups.push(part.value)
        change = null
      } else {
        if (!change) {
          change = { before: '', after: '', line }
          groups.push(change)
        }
        change[part.added ? 'after' : 'before'] += part.value
      }
      if (!part.added) line += (part.value.match(/\n/g) || []).length
    }
    for (const g of groups)
      if (typeof g !== 'string') {
        const label = node(
          'label',
          'accept',
          'Appliquer ce bloc · ligne ' + g.line,
        )
        g.input = node('input')
        g.input.type = 'checkbox'
        g.input.checked = true
        label.prepend(g.input)
        section.append(label, comparison(g.before, g.after, g.line))
      }
    plans.push(() => ({
      ...e,
      after: groups
        .map((g) =>
          typeof g === 'string' ? g : g.input.checked ? g.after : g.before,
        )
        .join(''),
    }))
  }
  foot.append(
    button('Tout cocher / décocher', () => {
      const checks = [...rows.querySelectorAll('input')],
        v = checks.some((c) => !c.checked)
      checks.forEach((c) => (c.checked = v))
    }),
    button('Refuser', () => dialog.close(), null, 'outline'),
    button(
      'Appliquer la sélection',
      async () => {
        const selected = plans.map((f) => f()).filter((e) => e.text !== e.after)
        if (selected.length) await applyBatch(selected)
        else dialog.close()
      },
      Check,
      'primary',
    ),
  )
}
import { patchStyles, connectPreview, inspect, tryStyle } from './preview'
const keepHistory = () => localStorage.getItem('keep-disk') === 'on'
async function restoreHistory(n) {
  if (!keepHistory() || !n.handle || n.archiveKey) return
  for (const key of await keys()) {
    if (!String(key).startsWith('disk-history:')) continue
    const saved = await get(key)
    if (saved?.handle && (await saved.handle.isSameEntry(n.handle))) {
      n.archiveKey = key
      n.versions = saved.versions
      return
    }
  }
}
async function persistHistory(n) {
  if (!keepHistory() || !n.handle || sensitive(n.path) || !n.versions?.length)
    return
  n.archiveKey ||= 'disk-history:' + crypto.randomUUID()
  await set(n.archiveKey, { handle: n.handle, versions: n.versions })
}
async function purgeDisk() {
  if (
    !(await ask(
      'Effacer les copies locales',
      'Les fichiers du disque et les projets du navigateur seront conservés.',
      null,
      'Effacer',
    ))
  )
    return
  localStorage.removeItem('keep-disk')
  for (const key of await keys())
    if (String(key).startsWith('disk-history:')) await del(key)
  note('Copies locales supprimées')
}
async function diskCompare(n) {
  const file = await n.handle.getFile(),
    disk = await file.text(),
    old = n.text
  const normalized = disk.replace(/\r\n?/g, '\n')
  modal('Disque → éditeur')
  const box = node('div', 'wideTool')
  panel.append(box)
  if (normalized === old) {
    box.textContent = 'Versions identiques.'
    return
  }
  box.append(
    comparison(normalized, old, 1),
    button(
      'Recharger depuis le disque',
      () => reloadFile(n.path),
      RotateCcw,
      'outline',
    ),
    button(
      'Conserver ma version sur le disque',
      async () => {
        if (
          !(await ask(
            'Remplacer la version sur le disque ?',
            n.path,
            null,
            'Enregistrer',
          ))
        )
          return
        if (n !== project.items.get(n.path) || n.text !== old) return
        const latest = await n.handle.getFile()
        if (
          latest.lastModified !== file.lastModified ||
          latest.size !== file.size
        )
          throw Error('Le disque a de nouveau changé.')
        n.saved = normalized
        n.version = file.lastModified
        n.size = file.size
        changed(n)
        await flush()
      },
      Save,
      'primary',
    ),
  )
}
const inspectButton = button(
  'Inspecter un élément',
  () => {
    if (!/\.html?$/i.test(entry)) return note('Choisissez une page HTML.')
    const enabled = inspectButton.getAttribute('aria-pressed') !== 'true'
    inspectButton.setAttribute('aria-pressed', enabled)
    inspect(enabled)
  },
  Scan,
  'icon',
)
$('#entry').before(inspectButton)
connectPreview({
  armed: () => inspectButton.getAttribute('aria-pressed') === 'true',
  overflow: (bad) => {
    $('#dimensions').classList.toggle('overflowing', bad)
    $('#dimensions').title = bad
      ? 'Débordement horizontal détecté'
      : 'Dimensions'
  },
  link: (path, line) =>
    button(path + ':' + line, async () => {
      await show(path)
      if (!$('#editor').hidden)
        await go(
          path,
          view.state.doc.line(Math.min(view.state.doc.lines, line)).from,
        )
    }),
  inspect: task(inspector),
})
async function inspector(data, path) {
  inspectButton.setAttribute('aria-pressed', 'false')
  if (!project.items.has(path) || typeof data.tag !== 'string') return
  const box = node('div', 'wideTool')
  modal('Inspecteur · ' + data.selector)
  panel.append(box)
  const source = (await read(path)).text()
  const text = await source
  const offset = Number(data.at),
    pos = text.slice(0, offset).replace(/\r\n/g, '\n').length
  const row = node('div', 'toolRow')
  box.append(row)
  row.append(
    node('b', '', Number(data.width) + ' × ' + Number(data.height) + ' px'),
    button(
      'Copier le sélecteur',
      () => navigator.clipboard.writeText(data.selector),
      Copy,
    ),
  )
  if (data.at && text[offset] === '<')
    row.append(
      button(
        path + ' · ligne ' + text.slice(0, offset).split('\n').length,
        () => {
          dialog.close()
          return go(path, pos)
        },
        CodeXml,
        'outline',
      ),
    )
  const targets = node('select')
  const sheets = await filesIndex((p) => p.endsWith('.css'))
  const rules = []
  for (const file of sheets) {
    for (const m of file.text.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
      const selector = m[1].trim()
      if (
        ![
          data.tag,
          data.selector,
          ...data.classes.map((c) => '.' + c),
          data.id ? '#' + data.id : '',
        ].some((k) => k && selector.split(/[\s,>+~:]+/).includes(k))
      )
        continue
      rules.push({ file, m, selector })
      targets.add(new Option(file.path + ' · ' + selector, rules.length - 1))
    }
  }
  if (rules.length) {
    const group = node('div', 'toolRow')
    group.append(
      targets,
      button(
        'Ouvrir la règle',
        () => {
          const { file, m } = rules[+targets.value]
          dialog.close()
          return go(file.path, m.index)
        },
        CodeXml,
      ),
    )
    box.append(group)
  }
  const edits = new Map()
  for (const key of [
    'color',
    'background-color',
    'font-size',
    'font-family',
    'padding',
    'margin',
    'border-radius',
    'display',
    'gap',
  ]) {
    const label = node('label', 'property', key),
      input = node('input')
    input.value = String(data.values[key] || '').slice(0, 300)
    input.oninput = () => {
      if (CSS.supports(key, input.value) && !/[;{}]/.test(input.value)) {
        edits.set(key, input.value)
        tryStyle(key, input.value)
      } else edits.delete(key)
    }
    label.append(input)
    box.append(label)
  }
  box.append(
    node(
      'p',
      'hint',
      rules.length
        ? 'Les valeurs calculées peuvent être testées ici. Vérifiez la règle proposée avant de modifier sa source.'
        : 'Test temporaire uniquement. Aucune règle simple trouvée dans les fichiers CSS.',
    ),
  )
  if (rules.length)
    box.append(
      button(
        'Comparer les modifications CSS',
        () => {
          if (!edits.size) return note('Modifiez une valeur valide.')
          const { file, m } = rules[+targets.value]
          let body = m[2].trimEnd()
          for (const [key, val] of edits) {
            const re = new RegExp('(^|[;\\s])(' + key + '\\s*:[^;}]*)', 'i')
            if (re.test(body))
              body = body.replace(re, (_, start) => start + key + ': ' + val)
            else
              body +=
                (body && !body.endsWith(';') ? ';' : '') +
                '\n  ' +
                key +
                ': ' +
                val +
                ';'
          }
          const after =
            file.text.slice(0, m.index) +
            m[1] +
            '{' +
            body +
            '\n}' +
            file.text.slice(m.index + m[0].length)
          reviewChanges([{ ...file, after }], 'Règle CSS · ' + file.path)
        },
        Check,
        'primary',
      ),
    )
  dialog.addEventListener(
    'close',
    () => {
      if (edits.size && !body.classList.contains('no-preview')) schedule()
    },
    { once: true },
  )
}
import { pattern, initColors } from './colors'
import { scanProblems } from './problems'
initColors({ modal, node, panel, button, dialog, note })
async function palette() {
  modal('Couleurs du projet')
  const box = node('div', 'groupResults')
  panel.append(box)
  const all = new Map()
  for (const { path, text } of await filesIndex((p) =>
    /\.(css|scss|html?|svg|[jt]sx?)$/i.test(p),
  )) {
    for (const m of text.matchAll(pattern())) {
      if (!CSS.supports('color', m[0])) continue
      if (!all.has(m[0])) all.set(m[0], [])
      all.get(m[0]).push({ path, at: m.index })
    }
  }
  for (const [color, hits] of all) {
    const group = node('details'),
      head = node('summary', '', color + ' · ' + hits.length),
      dot = node('i', 'colorDot')
    dot.style.backgroundColor = color
    head.prepend(dot)
    group.append(head)
    group.ontoggle = () => {
      if (group.children.length > 1) return
      for (const { path, at } of hits)
        group.append(
          button(path + ' · ' + at, () => {
            dialog.close()
            return go(path, at, color.length)
          }),
        )
    }
    box.append(group)
  }
  if (!all.size) box.textContent = 'Aucune couleur explicite trouvée.'
}
let scanId = 0
async function projectProblems() {
  const id = ++scanId,
    p = project,
    box = $('#diagnostics'),
    results = $('#diagnosticRows')
  box.hidden = false
  results.replaceChildren('Analyse…')
  const issues = []
  for (const f of await filesIndex((p) =>
    /\.(?:[cm]?js|tsx?|jsx|css|html?|json)$/i.test(p),
  )) {
    if (id !== scanId || p !== project) return
    if (f.text.length > 500000) continue
    for (const issue of scanProblems(f.path, f.text))
      issues.push({ ...issue, file: f })
    if (issues.length >= 2000) break
    if (issues.length % 15 === 0) await new Promise((ok) => setTimeout(ok, 0))
  }
  if (id !== scanId || p !== project) return
  const filter = $('#severity'),
    count = issues.filter((x) => !x.warn).length
  $('#diagnosticCount').textContent =
    count + ' erreurs · ' + (issues.length - count) + ' avertissements'
  function display() {
    results.replaceChildren()
    for (const issue of issues) {
      if (
        (filter.value === 'errors' && issue.warn) ||
        (filter.value === 'warnings' && !issue.warn)
      )
        continue
      const row = node('div', issue.warn ? 'warning' : 'problem')
      row.append(
        button(
          issue.path + ':' + issue.line + ':' + issue.col + '  ' + issue.label,
          () => go(issue.path, issue.at),
          TriangleAlert,
        ),
      )
      if (issue.fix)
        row.append(
          button('Image décorative · alt vide', () =>
            reviewChanges(
              [
                {
                  ...issue.file,
                  after:
                    issue.file.text.slice(0, issue.fix.at) +
                    issue.fix.insert +
                    issue.file.text.slice(issue.fix.at),
                },
              ],
              'Corriger l’image',
            ),
          ),
        )
      row.append(
        button(
          'Expliquer avec Codex',
          async () => {
            await go(issue.path, issue.at)
            promptCodex(
              'Explique cette erreur à la ligne ' +
                issue.line +
                ' : ' +
                issue.label,
            )
          },
          Blocks,
          'icon',
        ),
      )
      results.append(row)
    }
    if (!results.children.length)
      results.textContent = 'Aucun problème trouvé pour ce filtre.'
  }
  filter.onchange = display
  display()
}
const issuesBox = node('section', 'bottomTool')
issuesBox.id = 'diagnostics'
issuesBox.hidden = true
issuesBox.innerHTML =
  '<div class="toolRow"><b>Problèmes</b><span id="diagnosticCount"></span><select id="severity" aria-label="Gravité"><option value="">Tous</option><option value="errors">Erreurs</option><option value="warnings">Avertissements</option></select></div><div id="diagnosticRows"></div>'
issuesBox.firstChild.append(
  button('Actualiser', projectProblems, RefreshCw, 'icon'),
  button('Fermer les problèmes', () => (issuesBox.hidden = true), X, 'icon'),
)
$('#workspace').append(issuesBox)
const pins = new Set(),
  favorites = new Set()
let mru = [],
  temporary = ''
function onShow(n) {
  const isEnv = /^\.env(?:\.|$)/.test(pathName(n.path))
  $('#editor').classList.toggle('protectedEnv', isEnv)
  $('#maskEnv').hidden = !isEnv
  $('#maskEnv').setAttribute('aria-pressed', isEnv)

  mru = [n.path, ...mru.filter((p) => p !== n.path && tabs.includes(p))]
}
function resetTools() {
  pins.clear()
  favorites.clear()
  mru = []
  past = []
  future = []
  batchUndo = []
  temporary = ''
  queued.clear()
  issuesBox.hidden = true
  scanId++
}
function pin(path) {
  temporary = ''
  if (pins.has(path)) pins.delete(path)
  else pins.add(path)
  drawTabs()
}
function zen() {
  body.classList.toggle('zen')
  view.requestMeasure()
}
function tabActions(path) {
  const index = tabs.indexOf(path)
  function closeGroup(which) {
    const closing = tabs.filter(
      (key, i) => !pins.has(key) && key !== path && which(key, i),
    )
    recent.push(...closing)
    tabs = tabs.filter((k) => !closing.includes(k))
    if (!tabs.includes(active)) return show(path)
    drawTabs()
  }
  return [
    [pins.has(path) ? 'Désépingler' : 'Épingler', () => pin(path), Pin],
    [
      'Révéler dans l’explorateur',
      async () => {
        await show(path, false)
        panelMode(false)
        body.classList.remove('no-side', 'full')
        focusRow(path)
      },
      FolderTree,
    ],
    ['Fermer à gauche', () => closeGroup((_, i) => i < index)],
    ['Fermer à droite', () => closeGroup((_, i) => i > index)],
    ['Fermer les autres', () => closeGroup(() => true)],
    [
      'Fermer les autres enregistrés',
      () => closeGroup((key) => !project.items.get(key).dirty),
    ],
    ['Maximiser / restaurer', zen, Expand],
  ]
}
function findTab() {
  modal('Onglets ouverts')
  const q = node('input'),
    results = node('div', 'groupResults')
  q.placeholder = 'Filtrer les onglets'
  function renderList() {
    results.replaceChildren()
    for (const key of tabs.filter((p) =>
      p.toLowerCase().includes(q.value.toLowerCase()),
    ))
      results.append(
        button(
          key,
          () => {
            dialog.close()
            return show(key)
          },
          File,
        ),
      )
  }
  q.oninput = renderList
  q.onkeydown = (e) => {
    if (e.key === 'Enter') results.firstChild?.click()
  }
  panel.append(q, results)
  renderList()
  q.focus()
}
const snippetsKey = 'landing-snippets'
function snippets() {
  return JSON.parse(localStorage.getItem(snippetsKey) || '[]')
}
function forLanguage(path) {
  return snippets().filter(
    (s) => !s.ext || s.ext === '*' || s.ext.split(',').includes(ext(path)),
  )
}
function snippetManager() {
  modal('Extraits de code')
  const box = node('div', 'wideTool'),
    key = node('input'),
    language = node('input'),
    text = node('textarea'),
    controls = node('div', 'toolRow'),
    results = node('div', 'groupResults')
  const selection =
    active && !$('#editor').hidden
      ? view.state.sliceDoc(
          view.state.selection.main.from,
          view.state.selection.main.to,
        )
      : ''
  key.placeholder = 'Abréviation · ex. landingbtn'
  language.placeholder = 'Extensions · html,js ou *'
  language.value = active ? ext(active) : '*'
  text.placeholder = 'Code · utilisez ${1:nom} et ${2:valeur} pour les champs'
  text.value = selection
  function store(list) {
    if (
      !Array.isArray(list) ||
      list.some(
        (s) =>
          !s ||
          typeof s.key !== 'string' ||
          !s.key.trim() ||
          typeof s.ext !== 'string' ||
          typeof s.body !== 'string' ||
          !s.body,
      )
    )
      throw Error('Extraits invalides.')
    localStorage.setItem(snippetsKey, JSON.stringify(list))
    refreshList()
  }
  function refreshList() {
    results.replaceChildren()
    for (const [i, s] of snippets().entries()) {
      const row = node('div', 'toolRow')
      row.append(
        button(
          s.key + ' · ' + s.ext,
          () => {
            key.value = s.key
            language.value = s.ext
            text.value = s.body
          },
          CodeXml,
        ),
        button(
          'Supprimer',
          () => store(snippets().filter((_, j) => j !== i)),
          Trash2,
          'icon',
        ),
      )
      results.append(row)
    }
  }
  const input = node('input')
  input.type = 'file'
  input.accept = '.json'
  input.hidden = true
  input.onchange = task(async () => {
    if (input.files[0])
      store([...snippets(), ...JSON.parse(await input.files[0].text())])
  })
  controls.append(
    button(
      'Enregistrer',
      () => {
        const s = {
          key: key.value.trim(),
          ext: language.value.trim().toLowerCase() || '*',
          body: text.value,
        }
        store([
          s,
          ...snippets().filter((t) => t.key !== s.key || t.ext !== s.ext),
        ])
      },
      Save,
      'primary',
    ),
    button('Importer', () => input.click(), Upload),
    button(
      'Exporter',
      () =>
        download(
          new Blob([JSON.stringify(snippets(), null, 2)]),
          'extraits.json',
        ),
      Download,
    ),
  )
  box.append(key, language, text, controls, input, results)
  panel.append(box)
  refreshList()
  key.focus()
}
import { inspectFile } from './viewers'
function viewer(path) {
  return (
    /\.(json|csv|tsv|png|jpe?g|gif|webp|svg|ico|avif|pdf|woff2?|ttf|otf|zip)$/i.test(
      path,
    ) || /^\.env(?:\.|$)/.test(pathName(path))
  )
}
async function inspectFileAt(path) {
  const n = project.items.get(path)
  if (!n) return
  await load(n)
  if (n.binary && /\.(json|csv|tsv)$/i.test(path))
    return note('Taille ou encodage non pris en charge.')
  return inspectFile(path, {
    read,
    node,
    button,
    modal,
    panel,
    dialog,
    review: reviewChanges,
    n,
    download,
    ask,
  })
}
function openPreview() {
  if (!active) return
  entry = active
  preview(true)
}
const sensitive = (path) =>
  /(^|\/)(?:\.env(?:\.|$)|\.ssh\/|\.npmrc$|id_rsa|credentials|secrets?)|\.(?:pem|p12|pfx|key)$/i.test(
    path,
  )
function codexPanel() {
  body.classList.remove('no-side', 'full', 'zen')
  panelMode(true)
  extensions.context()
  if (!extensions.connected()) {
    note('Connectez le client local Codex pour continuer.')
    return false
  }
  return true
}
function promptCodex(instruction = '') {
  if (!codexPanel()) return
  if (!instruction && active && !sensitive(active) && !$('#editor').hidden)
    $('#editMode').click()
  const input = $('#instruction')
  input.value = instruction
  input.focus()
}
async function toCodex(paths) {
  if (!codexPanel()) return
  const p = project
  const incoming = []
  for (const path of paths) {
    const n = p.items.get(path)
    if (!n || n.dir || sensitive(path))
      throw Error('Sélectionnez des fichiers texte non sensibles · ' + path)
    await load(n)
    if (n.binary) throw Error('Fichier binaire · ' + path)
    const body = n.text
    incoming.push({
      name: path,
      n,
      body,
      size: new Blob([body]).size,
      text: async () => body,
    })
  }
  if (project === p) extensions.attachProject(incoming)
}
function reviewCodex(changes, attached, snapshot) {
  const allowed = new Map(
    attached
      .filter((f) => f.n)
      .map((f) => [f.name, { path: f.name, text: f.body, n: f.n }]),
  )
  if (snapshot.file && !snapshot.partial)
    allowed.set(snapshot.path, {
      path: snapshot.path,
      n: snapshot.file,
      text: snapshot.code,
    })
  const plans = []
  for (const c of changes) {
    const e = allowed.get(c.path)
    if (
      !e ||
      project.items.get(e.path) !== e.n ||
      typeof c.text !== 'string' ||
      e.text !== e.n.text
    )
      throw Error('Contexte périmé ou fichier non autorisé · ' + c.path)
    if (c.text !== e.text) plans.push({ ...e, after: c.text })
    allowed.delete(c.path)
  }
  if (!plans.length) return note('Aucune différence à appliquer.')
  reviewChanges(plans, 'Codex · révision multifichier')
}
function extraKeys(e) {
  if (
    e.target.closest('#extensionsPanel,input,textarea,select') ||
    e.defaultPrevented
  )
    return false
  const key = e.key.toLowerCase(),
    mod = e.ctrlKey || e.metaKey
  let fn
  if (mod && key === 'tab') fn = () => mru[1] && show(mru[1])
  if (mod && key === 'k') fn = () => promptCodex()
  if (mod && e.shiftKey && key === 'm') fn = projectProblems
  if (mod && e.shiftKey && key === 'h') fn = () => projectSearch()
  if (e.altKey && key === 'z') fn = zen
  if (e.altKey && ['arrowleft', 'arrowright'].includes(key))
    fn = () => travel(key === 'arrowleft')
  if (e.key === 'F12' && active)
    fn = () => follow(active, view.state, view.state.selection.main.head)
  if (!fn) return false
  e.preventDefault()
  e.stopPropagation()
  task(fn)()
  return true
}
function advancedItems() {
  const word = () => view.state.wordAt(view.state.selection.main.head)
  return [
    [
      'Rechercher et remplacer dans le projet',
      () => projectSearch(),
      Replace,
      'Ctrl ⇧ H',
    ],
    [
      'Annuler la dernière modification groupée',
      () =>
        batchUndo.length
          ? reviewChanges(batchUndo, 'Annuler la modification groupée')
          : note('Aucune modification groupée.'),
      Undo2,
    ],
    ['Annuler une opération de fichiers', ops.undo, RotateCcw],
    [
      'Aller à la définition',
      () => follow(active, view.state, view.state.selection.main.head),
      ArrowRight,
      'F12',
    ],
    [
      'Rechercher les références',
      () => {
        const r = word()
        projectSearch('', r ? view.state.sliceDoc(r.from, r.to) : '')
      },
      SearchCode,
    ],
    ['Développer Emmet', () => expandAt(active, view, true), CodeXml, 'Tab'],
    ['Extraits de code', snippetManager, CodeXml],
    ['Couleurs du projet', palette, Palette],
    ['Problèmes du projet', projectProblems, PanelBottom, 'Ctrl ⇧ M'],
    ['Demander à Codex', () => promptCodex(), Blocks, 'Ctrl K'],
    ...(viewer(active)
      ? [['Voir le contenu', () => inspectFileAt(active), Scan]]
      : []),
  ]
}
import { configureSize, dimensionsNow } from './devices'
function resizePreview() {
  modal('Dimensions de l’aperçu')
  const box = node('div', 'wideTool')
  panel.append(box)
  const [w, h, z] = dimensionsNow()
  function field(label, v, min, max) {
    const el = node('input')
    el.type = 'number'
    el.min = min
    el.max = max
    el.value = v
    const row = node('label', 'property', label)
    row.append(el)
    box.append(row)
    return el
  }
  const x = field('Largeur', w, 150, 5000),
    y = field('Hauteur', h, 150, 5000),
    zoom = field('Zoom %', z, 0, 200)
  box.append(
    node(
      'p',
      'hint',
      'Zoom à 0 pour ajuster à la fenêtre. Une échelle fixe permet de faire défiler la page.',
    ),
  )
  box.append(
    button(
      'Pivoter',
      () => {
        const v = x.value
        x.value = y.value
        y.value = v
      },
      RotateCcw,
    ),
    button(
      'Appliquer',
      () => {
        if (![x, y, zoom].every((el) => el.value && el.reportValidity())) return
        configureSize(+x.value, +y.value, +zoom.value)
        dialog.close()
      },
      Check,
      'primary',
    ),
  )
}
const dimensions = $('#dimensions')
dimensions.tabIndex = 0
dimensions.role = 'button'
dimensions.setAttribute('aria-label', 'Ajuster les dimensions')
dimensions.onclick = resizePreview
dimensions.onkeydown = (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    resizePreview()
  }
}
function favoriteList() {
  modal('Fichiers favoris')
  for (const path of favorites)
    if (project.items.has(path))
      panel.append(
        button(
          path,
          () => {
            dialog.close()
            return show(path)
          },
          Pin,
        ),
      )
  if (!panel.children.length)
    panel.append(
      node('p', 'hint', 'Clic droit sur un fichier → Ajouter aux favoris.'),
    )
}
function hiddenPaths() {
  return (project?.hiddenPaths || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
}
async function hidePaths() {
  const value = await ask(
    'Masquer des chemins',
    'Séparez les chemins ou extensions par des virgules. Exemple : dist, build, *.map',
    project.hiddenPaths || '',
  )
  if (value !== null) {
    project.hiddenPaths = value
    tree()
  }
}
const maskButton = button(
  'Afficher / masquer les secrets',
  () => {
    const masked = $('#editor').classList.toggle('protectedEnv')
    maskButton.setAttribute('aria-pressed', masked)
  },
  Scan,
  'icon',
)
maskButton.id = 'maskEnv'
maskButton.hidden = true
$('#actions').before(maskButton)
task(start)()
