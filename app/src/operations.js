// Plan every path before touching disk. Never remove a non-empty directory recursively.
export const inside = (p, root) => p === root || p.startsWith(root + '/')
export const roots = (paths) =>
  paths.filter(
    (p) => p && !paths.some((other) => other !== p && inside(p, other)),
  )
export function installOperations(api) {
  const {
    getProject,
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
    refresh,
    menu,
    modal,
    panel,
    selected,
    selectAll,
    destination,
    attach,
    find,
  } = api
  let clipboard,
    drag,
    busy = false
  const history = new WeakMap()
  const stack = (p) => {
    if (!history.has(p)) history.set(p, [])
    return history.get(p)
  }
  const snapshot = async (p, path) => {
    const n = p.items.get(path)
    if (!n) throw Error('Élément introuvable · ' + path)
    const file = n.handle && !n.dir ? await n.handle.getFile() : null
    if (
      file &&
      n.version !== undefined &&
      (file.lastModified !== n.version || file.size !== n.size)
    )
      throw Error('Actualisez le dossier · ' + path)
    if (file?.size > 100000000)
      throw Error('Fichier trop volumineux pour cette opération (100 Mo).')
    return {
      path,
      n,
      version: file?.lastModified,
      blob: n.dir
        ? null
        : new Blob([await (file ? file.arrayBuffer() : read(path, p))]),
    }
  }
  async function verify(item) {
    const { n, version, path } = item
    if (n.dirty) throw Error('Modifications en cours · ' + path)
    if (!n.handle) return
    if (n.dir) {
      for await (const h of n.handle.values())
        if (!getProject().items.has(join(path, h.name)))
          throw Error('Dossier incomplet ou modifié · ' + path)
    } else {
      const f = await n.handle.getFile()
      if (f.lastModified !== version || f.size !== item.blob.size)
        throw Error('Fichier modifié · ' + path)
    }
  }
  async function execute(plan, record = true) {
    const p = getProject()
    if (p.kind === 'files')
      throw Error('Ouvrez un dossier pour modifier son arborescence.')
    if (!plan.length || !(await flush()))
      throw Error('Sauvegarde nécessaire avant de continuer.')
    if (busy || p !== getProject())
      throw Error('Opération en cours ou projet différent.')
    busy = true
    const made = []
    const disk = p.kind === 'folder'
    const dir = (path) => (path ? p.items.get(path).handle : p.root)
    const check = () => {
      if (p !== getProject())
        throw Error('Projet différent. Actualisez le dossier.')
    }
    try {
      const targets = new Set()
      for (const item of plan) {
        if (item.src && item.n !== p.items.get(item.src))
          throw Error('La source a changé.')
        if (item.to) {
          validate(pathName(item.to), parent(item.to))
          if (targets.has(item.to))
            throw Error('Destination en double · ' + item.to)
          targets.add(item.to)
        }
        if (item.src) await verify(item)
      }
      const ascending = [...plan].sort(
        (a, b) => (a.to || '').length - (b.to || '').length,
      )
      for (const item of ascending) {
        check()
        if (!item.to) continue
        const { n, to, blob } = item
        const handle = disk
          ? await fresh(dir(parent(to)), pathName(to), n.dir)
          : null
        if (handle && !n.dir) await write(handle, blob)
        const target = {
          path: to,
          dir: n.dir,
          handle,
          blob: disk ? undefined : blob,
          versions: item.copy ? [] : n.versions,
        }
        p.items.set(to, target)
        made.push(target)
        if (handle && !n.dir) {
          const f = await handle.getFile()
          if (f.size !== blob.size)
            throw Error('Vérification impossible · ' + to)
          const a = new Uint8Array(await f.arrayBuffer()),
            b = new Uint8Array(await blob.arrayBuffer())
          if (a.some((v, i) => v !== b[i]))
            throw Error('Copie différente · ' + to)
          target.createdAt = f.lastModified
        }
        item.target = target
      }
      const remove = plan
        .filter((i) => i.src && !i.copy)
        .sort((a, b) => b.src.length - a.src.length)
      for (const item of remove) await verify(item)
      for (const item of remove) {
        check()
        await verify(item)
        if (disk && item.target?.handle && !item.n.dir) {
          const copy = await item.target.handle.getFile()
          if (
            copy.size !== item.blob.size ||
            copy.lastModified !== item.target.createdAt
          )
            throw Error('La destination a changé. Original conservé.')
        }
        if (item.n.dirty) throw Error('Des modifications sont en cours.')
        if (disk) await dir(parent(item.src)).removeEntry(pathName(item.src))
        p.items.delete(item.src)
      }
      if (record) {
        const entries = stack(p)
        entries.push(
          plan.map((i) => ({
            src: i.to,
            to: i.copy ? null : i.src,
            path: i.to,
            n: i.target || i.n,
            version: i.target?.createdAt,
            blob: i.blob,
          })),
        )
        while (
          entries.length > 1 &&
          (entries.length > 10 ||
            entries.flat().reduce((sum, i) => sum + (i.blob?.size || 0), 0) >
              120000000)
        )
          entries.shift()
      }
    } finally {
      busy = false
      if (p === getProject())
        await refresh(
          plan.filter((i) => !i.copy && !p.items.has(i.src)),
          made,
        )
    }
  }
  async function undo() {
    const p = getProject(),
      entries = stack(p),
      plan = entries.at(-1)
    if (!plan) return note('Aucune opération à annuler.')
    if (!(await flush())) return
    for (const i of plan) {
      if (!i.src) continue
      if (i.n !== p.items.get(i.src))
        throw Error('Arborescence modifiée. Annulation impossible.')
      if (
        i.n.dir &&
        [...p.items.keys()].some(
          (k) => inside(k, i.src) && !plan.some((v) => v.src === k),
        )
      )
        throw Error('Le dossier contient de nouveaux fichiers.')
      if (!i.n.dir) {
        const s = await snapshot(p, i.src)
        if (!i.to) {
          const a = new Uint8Array(await s.blob.arrayBuffer()),
            b = new Uint8Array(await i.blob.arrayBuffer())
          if (a.length !== b.length || a.some((v, j) => v !== b[j]))
            throw Error('La copie a été modifiée. Elle est conservée.')
        }
        Object.assign(i, s)
      }
    }
    if (
      p.kind === 'folder' &&
      !(await ask(
        'Annuler sur le disque',
        'Inverser la dernière opération sur ' + plan.length + ' éléments ?',
        null,
        'Continuer',
      ))
    )
      return
    await execute(plan, false)
    entries.pop()
    for (const earlier of entries.flat()) {
      const restored = plan.find(
        (item) => item.to === earlier.src && item.target,
      )
      if (restored) earlier.n = restored.target
    }
  }
  async function transfer(paths, base, mode, names) {
    const p = getProject(),
      list = roots(paths)
    if (!list.length || !(await flush())) return
    if (p !== getProject()) return
    const plan = []
    for (const root of list) {
      if (!p.items.has(root)) throw Error('Sélection périmée.')
      if (mode !== 'delete' && inside(base, root))
        throw Error('Un dossier ne peut pas se contenir.')
      let name = names?.get(root) || pathName(root)
      if (mode === 'move' && join(base, name) === root) continue
      if (mode === 'copy' && !names) {
        let k = 1
        while (
          p.items.has(join(base, name)) ||
          plan.some((i) => i.to === join(base, name))
        ) {
          const original = pathName(root),
            at = original.lastIndexOf('.'),
            pos = at > 0 && !p.items.get(root).dir ? at : original.length
          name =
            original.slice(0, pos) +
            '-copie' +
            (k > 1 ? k : '') +
            original.slice(pos)
          k++
        }
      }
      for (const src of p.items.keys())
        if (inside(src, root)) {
          const to =
            mode === 'delete' ? null : join(base, name) + src.slice(root.length)
          plan.push({ src, to, copy: mode === 'copy' })
        }
    }
    if (!plan.length) return
    if (mode === 'delete' || (p.kind === 'folder' && mode === 'move')) {
      if (
        !(await ask(
          mode === 'delete'
            ? 'Supprimer la sélection ?'
            : 'Déplacer sur le disque ?',
          list.join(', ') +
            ' · ' +
            plan.length +
            ' éléments' +
            (mode === 'delete'
              ? ' seront supprimés.'
              : ' vers ' +
                (base || p.name) +
                ' après vérification des copies.'),
          null,
          mode === 'delete' ? 'Supprimer' : 'Déplacer',
        ))
      )
        return
    }
    let bytes = 0
    for (const item of plan) {
      if (getProject() !== p) return
      Object.assign(item, await snapshot(p, item.src))
      bytes += item.blob?.size || 0
      if (bytes > 100000000)
        throw Error('Plus de 100 Mo. Sélectionnez moins de fichiers.')
    }
    await execute(plan)
    if (mode === 'move') clipboard = null
  }
  function clip(paths, mode) {
    clipboard = { p: getProject(), paths, mode }
    note(paths.length + (mode === 'move' ? ' à déplacer' : ' à copier'))
  }
  const paste = (base) =>
    clipboard?.p === getProject()
      ? transfer(clipboard.paths, base, clipboard.mode)
      : note('Presse-papiers de projet vide.')
  async function rename(paths) {
    const many = paths.length > 1
    if (many && new Set(paths.map(parent)).size > 1)
      throw Error('Sélectionnez des éléments du même dossier.')
    const pattern = await ask(
      many ? 'Renommer en série' : 'Renommer',
      many
        ? 'Utilisez {n} pour le numéro et {nom} pour le nom sans extension. Les extensions sont conservées.'
        : paths[0],
      many ? '{nom}-{n}' : pathName(paths[0]),
    )
    if (!pattern) return
    const names = new Map(
      paths.map((p, i) => {
        const file = pathName(p),
          j = file.lastIndexOf('.'),
          suffix = j > 0 && !getProject().items.get(p).dir ? file.slice(j) : ''
        return [
          p,
          many
            ? pattern
                .replaceAll('{n}', String(i + 1))
                .replaceAll(
                  '{nom}',
                  file.slice(0, file.length - suffix.length),
                ) + suffix
            : pattern,
        ]
      }),
    )
    return transfer(paths, parent(paths[0]), 'move', names)
  }
  function commands(paths, base) {
    const p = getProject()
    const a = []
    if (p.kind !== 'files') {
      if (paths.length)
        a.push(
          ['Copier', () => clip(paths, 'copy'), null, 'Ctrl C'],
          ['Couper', () => clip(paths, 'move'), null, 'Ctrl X'],
          [
            'Dupliquer la sélection',
            () => transfer(paths, parent(paths[0]), 'copy'),
            null,
            'Ctrl D',
          ],
          ['Renommer', () => rename(paths), null, 'F2'],
          [
            'Supprimer',
            () => transfer(paths, '', 'delete'),
            api.trash,
            'Suppr',
          ],
        )
      if (clipboard?.p === p)
        a.push(['Coller ici', () => paste(base), null, 'Ctrl V'])
      if (stack(p).length)
        a.push(['Annuler la dernière opération', undo, null, 'Ctrl Z'])
    }
    if (paths.length)
      a.push(
        ['Ajouter au contexte Codex', () => attach(paths)],
        [
          'Propriétés',
          async () => {
            const rows = await Promise.all(
              paths.map(async (path) => {
                const n = p.items.get(path),
                  file = n.dir
                    ? null
                    : n.handle
                      ? await n.handle.getFile()
                      : n.blob
                return (
                  path +
                  ' · ' +
                  (file
                    ? file.size +
                      ' octets' +
                      (file.lastModified
                        ? ' · ' + new Date(file.lastModified).toLocaleString()
                        : '')
                    : 'Dossier')
                )
              }),
            )
            modal('Propriétés')
            for (const line of rows) panel.append(api.node('p', 'hint', line))
          },
        ],
      )
    a.push(['Rechercher dans ce dossier', () => find(base)])
    return a
  }
  const tree = document.querySelector('#tree'),
    root = document.querySelector('#project')
  const pathsFor = (path) => (selected().includes(path) ? selected() : [path])
  const rowOf = (e) => e.target.closest('[data-path]')
  tree.ondragstart = (e) => {
    const row = rowOf(e)
    if (!row) return
    drag = { p: getProject(), paths: pathsFor(row.dataset.path) }
    e.dataTransfer.setData('application/x-landing', 'selection')
    e.dataTransfer.effectAllowed = 'copyMove'
  }
  let hover, delay
  function clean() {
    clearTimeout(delay)
    hover?.classList.remove('landing-target')
    hover = null
  }
  document.addEventListener('dragend', () => {
    drag = null
    clean()
  })
  for (const box of [tree, root]) {
    box.ondragover = (e) => {
      if (!drag || drag.p !== getProject()) return
      e.preventDefault()
      e.dataTransfer.dropEffect = e.ctrlKey || e.altKey ? 'copy' : 'move'
      const row = rowOf(e) || root
      if (hover === row) return
      clean()
      hover = row
      row.classList.add('landing-target')
      const path = row.dataset.path
      if (path && getProject().items.get(path)?.dir)
        delay = setTimeout(() => api.expand(path), 650)
    }
    box.ondragleave = (e) => {
      if (!box.contains(e.relatedTarget)) clean()
    }
    box.ondrop = task(async (e) => {
      if (!drag || drag.p !== getProject()) return
      e.preventDefault()
      e.stopPropagation()
      const path = rowOf(e)?.dataset.path || '',
        paths = drag.paths
      drag = null
      clean()
      await transfer(
        paths,
        getProject().items.get(path)?.dir ? path : parent(path),
        e.ctrlKey || e.altKey ? 'copy' : 'move',
      )
    })
  }
  root.oncontextmenu = (e) => {
    e.preventDefault()
    menu(root, commands([], ''), e)
  }
  tree.tabIndex = 0
  function keys(e) {
    if (!e.target.closest('#tree,#project')) return false
    const paths = selected(),
      key = e.key.toLowerCase(),
      mod = e.ctrlKey || e.metaKey
    if (!mod && key === 'enter') return false
    const action = mod
      ? {
          a: selectAll,
          c: () => clip(paths, 'copy'),
          x: () => clip(paths, 'move'),
          v: () => paste(destination()),
          d: () => transfer(paths, parent(paths[0]), 'copy'),
          z: undo,
        }[key]
      : {
          delete: () => transfer(paths, '', 'delete'),
          f2: () => rename(paths),
        }[key]
    if (!action || (!paths.length && !['a', 'v', 'z'].includes(key)))
      return false
    e.preventDefault()
    task(action)()
    return true
  }
  return { commands, keys, undo }
}
