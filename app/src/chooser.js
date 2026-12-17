import { createElement as icon, Search, Files, Terminal, File } from 'lucide'

const normalize = (s) =>
  s.toLocaleLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
export function choose(
  mode,
  { modal, panel, node, button, commands, project, open, badge, read },
) {
  modal('Accès rapide')
  const dialog = panel.closest('dialog')
  const modes = node('div', 'chooser'),
    input = node('input'),
    results = node('div', 'results matches'),
    info = node('p', 'hint')
  const paths = Array.from(project.items.values()).filter((n) => !n.dir)
  const help = node(
    'div',
    'palette-help',
    '↑ ↓  Sélectionner     ↵  Ouvrir     Échap  Fermer',
  )
  panel.append(input, modes, results, info, help)
  input.setAttribute('aria-controls', 'palette-results')
  results.id = 'palette-results'
  info.setAttribute('role', 'status')
  input.autocomplete = 'off'
  input.spellcheck = false
  let sequence = 0,
    selected = -1,
    delay
  function select(index) {
    const rows = results.querySelectorAll('button')
    if (!rows.length) return
    rows[selected]?.classList.remove('chosen')
    selected = (index + rows.length) % rows.length
    rows[selected].classList.add('chosen')
    rows[selected].scrollIntoView({ block: 'nearest' })
  }
  function add(text, fn, symbol, key) {
    const row = button(
      text,
      () => {
        dialog.close()
        return fn()
      },
      symbol,
    )
    const q = normalize(input.value),
      i = normalize(text).indexOf(q)
    if (q && i >= 0 && mode !== 1) {
      row.lastChild.replaceChildren(
        text.slice(0, i),
        node('mark', '', text.slice(i, i + q.length)),
        text.slice(i + q.length),
      )
    }
    if (key) row.append(node('kbd', '', key))
    results.append(row)
    if (selected < 0) select(0)
    return row
  }
  function update() {
    clearTimeout(delay)
    const ticket = ++sequence,
      q = input.value
    selected = -1
    results.replaceChildren()
    const matches = (s) => normalize(s).includes(normalize(q))
    if (mode === 0) {
      const filtered = paths.filter((n) => matches(n.path))
      filtered.sort(
        (a, b) =>
          normalize(a.path).indexOf(normalize(q)) -
          normalize(b.path).indexOf(normalize(q)),
      )
      for (const { path } of filtered.slice(0, 100))
        add(path, () => open(path)).prepend(badge(path))
    } else if (mode === 2) {
      for (const item of commands) {
        if (!item || !matches(item[0])) continue
        add(...item)
      }
    } else {
      info.textContent = q
        ? 'Recherche en cours…'
        : 'Cherchez dans les fichiers texte du projet.'
      if (q) delay = setTimeout(() => scan(q, ticket), 130)
      return
    }
    info.textContent = results.childElementCount ? '' : 'Aucun résultat'
  }
  async function scan(q, ticket) {
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu')
    const stale = () =>
      sequence !== ticket || !dialog.open || !panel.contains(input)
    let skipped = 0
    for (const n of paths) {
      if (stale()) return
      if (
        n.binary ||
        /\.(?:png|jpe?g|woff2?|gif|webp|pdf|zip|mp[34])$/i.test(n.path)
      )
        continue
      let text = n.text
      if (text === undefined) {
        try {
          const blob = await read(n.path, project)
          if (blob.size > 5000000) continue
          text = (await blob.text()).replace(/\r\n?/g, '\n')
        } catch {
          skipped++
          continue
        }
        if (stale()) return
        if (text.includes('\0')) continue
      }
      let line = 1,
        previous = 0
      for (const m of text.matchAll(re)) {
        const start = m.index,
          end = start + m[0].length
        line += text.slice(previous, start).split('\n').length - 1
        previous = start
        const row = add(
          n.path + ' · ' + line,
          () => open(n.path, start, m[0]),
          File,
        )
        const snippet = node('small', 'match')
        snippet.append(
          text
            .slice(Math.max(start - 35, 0), start)
            .split('\n')
            .pop(),
          node('mark', '', m[0]),
          text.slice(end, end + 72).split('\n')[0],
        )
        row.lastChild.append(snippet)
        if (results.childElementCount >= 150) {
          info.textContent = '150 premiers résultats · Affinez la recherche.'
          return
        }
      }
    }
    const total = results.childElementCount
    info.textContent =
      (total
        ? total + ' résultat' + (total > 1 ? 's' : '')
        : 'Aucun résultat') +
      (skipped ? ' · ' + skipped + ' fichiers inaccessibles' : '')
  }
  for (const [i, [name, symbol]] of [
    ['Fichiers', Files],
    ['Texte', Search],
    ['Commandes', Terminal],
  ].entries()) {
    modes.append(button(name, () => change(i), symbol))
  }
  function change(index) {
    mode = index
    Array.from(modes.children).forEach((el, i) => {
      el.classList.toggle('active', i === mode)
      el.setAttribute('aria-pressed', i === mode)
    })
    input.placeholder = [
      'Nom ou chemin du fichier',
      'Texte à rechercher dans le projet',
      'Rechercher une commande',
    ][mode]
    input.setAttribute('aria-label', input.placeholder)
    input.value = ''
    input.focus()
    update()
  }
  input.oninput = update
  input.onkeydown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      select(selected + (e.key === 'ArrowDown' ? 1 : -1))
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      results.querySelector('.chosen')?.click()
    }
  }
  change(mode)
}
