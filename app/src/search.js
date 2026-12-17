// Isolate user-entered regular expressions so pathological matches can be stopped.
function workerMain() {
  self.onmessage = ({
    data: { q, regexp, word, exact, replacement, files },
  }) => {
    try {
      const source = regexp ? q : q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const re = new RegExp(
        word
          ? '(?<![\\p{L}\\p{N}_])(?:' + source + ')(?![\\p{L}\\p{N}_])'
          : source,
        exact ? 'gu' : 'giu',
      )
      const groups = []
      let total = 0
      for (const { path, text } of files) {
        const hits = []
        let line = 1,
          prev = 0
        for (const m of text.matchAll(re)) {
          if (++total > 50000)
            throw Error('Plus de 50 000 résultats. Précisez la recherche.')
          line += text.slice(prev, m.index).split('\n').length - 1
          prev = m.index
          hits.push({
            at: m.index,
            len: m[0].length,
            line,
            label: text
              .slice(
                Math.max(text.lastIndexOf('\n', prev - 1) + 1, prev - 30),
                prev + 95,
              )
              .split('\n')[0],
          })
        }
        if (hits.length) {
          const after = text.replace(
            re,
            regexp ? replacement : () => replacement,
          )
          if (after.length > 5000000)
            throw Error('Fichier résultant trop volumineux.')
          groups.push({ path, hits, after })
        }
      }
      self.postMessage({ groups, total })
    } catch (e) {
      self.postMessage({ error: e.message })
    }
  }
}
function filter(value, path) {
  return value
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .some((pattern) => {
      if (pattern.endsWith('/'))
        return path.startsWith(pattern) || path.includes('/' + pattern)
      const regex = pattern
        .replace(/[.+^$()|[\]{}\\]/g, '\\$&')
        .replaceAll('**/', '')
        .replaceAll('*', '.*')
        .replaceAll('?', '.')
      return new RegExp('(^|/)' + regex + '$', 'i').test(path)
    })
}
export function searchUI(
  { modal, panel, node, button, dialog, files, goto, review },
  base = '',
  initial = '',
) {
  modal('Recherche dans le projet')
  const box = node('div', 'wideTool'),
    buttons = node('div', 'toolRow'),
    info = node('p', 'hint'),
    results = node('div', 'groupResults')
  const history = JSON.parse(localStorage.getItem('search-recent') || '[]')
  function field(label, value = '') {
    const el = node('input')
    el.placeholder = label
    el.value = value
    el.setAttribute('aria-label', label)
    box.append(el)
    return el
  }
  const q = field('Rechercher', initial),
    replacement = field('Remplacer par'),
    include = field('Inclure · *.css, *.html'),
    exclude = field('Exclure · dist/, build/')
  const list = node('datalist')
  list.id = 'queryHistory'
  for (const value of history) list.append(new Option(value, value))
  q.setAttribute('list', list.id)
  box.append(list)
  function flag(name) {
    const label = node('label', '', name),
      el = node('input')
    el.type = 'checkbox'
    label.prepend(el)
    buttons.append(label)
    return el
  }
  const exact = flag('Casse'),
    word = flag('Mot entier'),
    regexp = flag('Regex')
  let timer,
    worker,
    sequence = 0
  function stop() {
    clearTimeout(timer)
    worker?.terminate()
    sequence++
  }
  dialog.addEventListener('close', stop, { once: true })
  function remember() {
    if (q.value)
      localStorage.setItem(
        'search-recent',
        JSON.stringify([...new Set([q.value, ...history])].slice(0, 12)),
      )
  }
  const replace = button(
    'Comparer les modifications',
    () => {},
    null,
    'primary',
  )
  buttons.append(replace)
  replace.disabled = true
  box.append(buttons, info, results)
  panel.append(box)
  if (base) box.prepend(node('strong', '', base + '/'))
  async function scan() {
    stop()
    results.replaceChildren()
    replace.disabled = true
    info.textContent = ''
    if (!q.value) return
    const seq = sequence
    info.textContent = 'Recherche…'
    const entries = await files(
      (path) =>
        (!base || path.startsWith(base + '/')) &&
        (!include.value || filter(include.value, path)) &&
        !filter(exclude.value, path),
    )
    if (seq !== sequence || !box.isConnected) return
    const url = URL.createObjectURL(
      new Blob(['(' + workerMain.toString() + ')()'], {
        type: 'text/javascript',
      }),
    )
    worker = new Worker(url)
    URL.revokeObjectURL(url)
    timer = setTimeout(() => {
      stop()
      info.textContent = 'Recherche trop longue. Précisez le filtre.'
    }, 5000)
    worker.onmessage = ({ data }) => {
      stop()
      if (data.error) {
        info.textContent = data.error
        return
      }
      info.textContent =
        data.total + ' résultat(s) · ' + data.groups.length + ' fichier(s)'
      const byPath = new Map(entries.map((e) => [e.path, e])),
        changes = []
      for (const { path, hits, after } of data.groups) {
        const entry = byPath.get(path)
        if (after !== entry.text) changes.push({ ...entry, after })
        const group = node('details'),
          head = node('summary', '', path + ' · ' + hits.length)
        group.append(head)
        group.open = data.groups.length <= 10
        let index = 0
        const more = button('Afficher la suite', page)
        function page() {
          more.remove()
          for (const hit of hits.slice(index, index + 100)) {
            group.append(
              button(hit.line + '    ' + hit.label, () => {
                remember()
                dialog.close()
                return goto(path, hit.at, hit.len)
              }),
            )
          }
          index += 100
          if (index < hits.length) group.append(more)
        }
        group.ontoggle = () => {
          if (group.open && !index) page()
        }
        results.append(group)
      }
      replace.disabled = !changes.length
      replace.onclick = () => {
        remember()
        review(changes, 'Remplacement global')
      }
    }
    worker.postMessage({
      q: q.value,
      replacement: replacement.value,
      exact: exact.checked,
      word: word.checked,
      regexp: regexp.checked,
      files: entries.map(({ path, text }) => ({ path, text })),
    })
  }
  box.oninput = () => {
    stop()
    replace.disabled = true
    timer = setTimeout(scan, 210)
  }
  q.onkeydown = (e) => {
    if (e.key === 'Enter') {
      remember()
      scan()
    }
  }
  q.focus()
  scan()
}
