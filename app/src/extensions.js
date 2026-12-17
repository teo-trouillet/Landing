import { markdown, comparison } from './review'
import {
  createElement as icon,
  Terminal,
  Settings2,
  Files,
  X,
  Plus,
  Paperclip,
  History,
  ArrowUp,
  Copy,
  Download,
} from 'lucide'

const $ = (id) => document.getElementById(id)
function text(tag, value) {
  const element = document.createElement(tag)
  element.textContent = value
  return element
}
export function installExtensions({
  reviewCodex,
  sensitive,
  mention,
  paths,
  view,
  current,
  modal,
  panel,
  dialog,
  button,
  note,
}) {
  let token = '',
    request = null,
    mode = 'ask',
    source = null
  const scope = $('scope'),
    input = $('instruction'),
    log = $('messages'),
    send = $('sendCodex')
  for (const [id, symbol] of Object.entries({
    backFiles: Files,
    closeExtensions: X,
    connection: Settings2,
    clearChat: Plus,
    threads: History,
    attach: Paperclip,
  })) {
    $(id).append(icon(symbol))
    $(id).setAttribute('aria-label', $(id).title)
  }
  $('codexLogo').append(icon(Terminal))
  $('connector').prepend(icon(Download))
  $('backFiles').onclick = () => $('sidebar').click()
  $('closeExtensions').onclick = () => document.body.classList.add('no-side')
  let enabled = localStorage.getItem('codex-enabled') !== 'off',
    threads = [],
    files = [],
    turns = []
  function filter() {
    const match = 'codex openai assistant'.includes(
      $('extFilter').value.trim().toLowerCase(),
    )
    $('codexCard').hidden = !match
    $('noExtensions').hidden = match
    $('composer').hidden = !match || !token || !$('pairing').hidden
  }
  $('extFilter').oninput = filter
  $('enableCodex').onclick = () => {
    enabled = !enabled
    localStorage.setItem('codex-enabled', enabled ? 'on' : 'off')
    disconnect()
  }
  function showSetup(open) {
    $('enableCodex').setAttribute('aria-checked', enabled)
    $('connection').hidden = !enabled
    $('pairing').hidden = !open || !enabled
    $('connection').setAttribute('aria-expanded', open)
    $('conversation').hidden = $('composer').hidden = !token || open
    $('pairForm').hidden = !!token
    $('disconnect').hidden = !token
    $('codexState').textContent = !enabled
      ? 'Désactivé'
      : token
        ? 'Connecté au client local'
        : 'Non connecté'
    $('codexState').classList.toggle('connected', !!token)
    $('extensionsPanel').querySelector('.ext-scroll').scrollTop = 0
  }
  function error(message = '') {
    $('codexError').textContent = message
    $('codexError').hidden = !message
    if (message) $('codexError').scrollIntoView({ block: 'nearest' })
  }
  function attachments() {
    $('attachments').replaceChildren(
      ...files.map((f, i) =>
        button(
          f.name,
          () => {
            files.splice(i, 1)
            context()
            attachments()
          },
          X,
        ),
      ),
    )
  }
  $('attach').onclick = () => $('attachFiles').click()
  $('attachFiles').onchange = (e) => {
    const incoming = [...e.target.files]
    e.target.value = ''
    if (incoming.some((f) => sensitive(f.name)))
      return error('Les fichiers sensibles ne peuvent pas être joints.')
    if (incoming.concat(files).reduce((sum, f) => sum + f.size, 0) > 60000)
      return error('Pièces jointes limitées à 60 Ko.')
    files.push(...incoming)
    attachments()
  }
  function fresh() {
    $('mentions')?.replaceChildren()
    files = []
    turns = []
    attachments()
    $('includeThread').checked = false
    $('includeHistory').hidden = true
    input.style.height = ''

    request?.abort()
    request = null
    source = null
    input.readOnly = false
    input.value = ''
    scope.value = 'none'
    mode = 'ask'
    log.replaceChildren(
      text(
        'p',
        'Seuls votre demande et les éléments choisis seront envoyés à Codex.',
      ),
    )
    error()
    context()
  }
  function reset() {
    threads = []
    fresh()
  }
  function archive() {
    if (!turns.length) return
    threads.unshift({ name: turns[0].question.slice(0, 55), turns })
    threads.length = Math.min(10, threads.length)
  }
  $('threads').onclick = () => {
    modal('Historique de la session')
    if (!threads.length)
      panel.append(text('p', 'Les conversations précédentes apparaîtront ici.'))
    for (const thread of threads)
      panel.append(
        button(
          thread.name,
          () => {
            archive()
            fresh()
            dialog.close()
            turns = thread.turns.slice()
            for (const item of turns) {
              message('Vous', item.question)
              message('Codex', item.answer, true)
            }
            $('includeHistory').hidden = false
          },
          History,
          'thread',
        ),
      )
  }
  function disconnect() {
    token = ''
    reset()
    showSetup(true)
  }
  $('disconnect').onclick = disconnect
  $('clearChat').onclick = () => {
    archive()
    fresh()
  }
  $('connection').onclick = () => showSetup(!token || $('pairing').hidden)
  async function call(route, data, key, signal) {
    const res = await fetch('http://127.0.0.1:47681/' + route, {
      method: 'POST',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + key,
      },
      body: JSON.stringify(data),
      signal,
    })
    const answer = await res.json()
    if (!res.ok) {
      if (res.status === 401) {
        token = ''
        showSetup(true)
      }
      throw Error(answer.error || 'Connexion refusée.')
    }
    return answer
  }
  $('pairForm').onsubmit = async (event) => {
    event.preventDefault()
    const key = $('pairCode').value.trim(),
      submit = event.submitter || $('pairForm').querySelector('button')
    if (!/^[a-zA-Z0-9_-]{24}$/.test(key))
      return error('Collez le code de 24 caractères du terminal.')
    submit.disabled = true
    error()
    try {
      const answer = await call('pair', {}, key, AbortSignal.timeout(15000))
      if (!answer.connected) throw Error()
      if (answer.version !== 3)
        throw Error(
          'Téléchargez et relancez le nouveau connecteur pour les modifications multifichiers.',
        )
      if (!enabled) return
      token = key
      $('pairCode').value = ''
      showSetup(false)
      context()
      input.focus()
    } catch (e) {
      error(
        e instanceof TypeError || e.name === 'TimeoutError'
          ? 'Connecteur inaccessible. Vérifiez le terminal et l’accès au réseau local.'
          : e.message,
      )
    } finally {
      submit.disabled = false
    }
  }
  let checking = false
  setInterval(async () => {
    if (!token || checking || document.hidden) return
    const key = token
    checking = true
    try {
      await call('pair', {}, key, AbortSignal.timeout(4000))
    } catch {
      if (token === key) {
        token = ''
        showSetup(true)
        error('Connecteur hors ligne. Relancez-le pour continuer.')
      }
    } finally {
      checking = false
    }
  }, 15000)
  function context() {
    const n = current(),
      sel = view.state.selection.main
    if (source !== n) {
      source = n
      scope.value = 'none'
      mode = 'ask'
    }
    if (!token || $('extensionsPanel').hidden) return
    const selected = n && !sel.empty
    scope.options[1].disabled = !selected
    scope.options[2].disabled = !n
    scope.options[1].textContent = selected
      ? 'Sélection · ' +
        (sel.to - sel.from) +
        ' caractère' +
        (sel.to - sel.from === 1 ? '' : 's')
      : 'Sélection'
    scope.options[2].textContent = n ? 'Fichier · ' + n.path : 'Fichier actif'
    if (!selected && scope.value === 'selection') scope.value = 'none'
    scope.options[0].disabled = mode === 'edit' && !files.some((f) => f.n)
    $('editMode').disabled = !n && !files.some((f) => f.n)
    $('editMode').title = n
      ? 'Proposer une modification'
      : 'Ouvrez un fichier texte pour le modifier'
    $('askMode').setAttribute('aria-pressed', mode === 'ask')
    $('editMode').setAttribute('aria-pressed', mode === 'edit')
    input.placeholder =
      mode === 'edit'
        ? 'Décrivez le changement souhaité…'
        : 'Posez une question à Codex…'
    send.disabled =
      !request &&
      mode === 'edit' &&
      scope.value === 'none' &&
      !files.some((f) => f.n)
    const label = request ? 'Arrêter' : 'Envoyer'
    if (
      send.textContent !== label ||
      (!request && !send.querySelector('svg'))
    ) {
      send.textContent = label
      if (!request) send.append(icon(ArrowUp))
    }
  }
  $('askMode').onclick = () => {
    mode = 'ask'
    context()
  }
  $('editMode').onclick = () => {
    mode = 'edit'
    scope.value = files.some((f) => f.n)
      ? 'none'
      : view.state.selection.main.empty
        ? 'file'
        : 'selection'
    context()
  }
  scope.onchange = context
  function review(snapshot, replacement, trigger) {
    modal('Proposition de Codex')
    panel.append(
      text(
        'p',
        snapshot.path +
          ' · ' +
          (snapshot.partial ? 'Sélection' : 'Fichier entier'),
      ),
    )
    panel.append(
      comparison(
        snapshot.code,
        replacement,
        snapshot.doc.lineAt(snapshot.from).number,
      ),
    )
    const actions = text('div', '')
    actions.className = 'formend'
    actions.append(
      button(
        'Refuser',
        () => {
          trigger.disabled = true
          trigger.textContent = 'Refusé'
          dialog.close()
        },
        null,
        'outline',
      ),
      button(
        'Accepter',
        () => {
          if (
            current() !== snapshot.file ||
            current()?.path !== snapshot.path ||
            view.state.doc !== snapshot.doc
          ) {
            note(
              'Fichier modifié ou inactif. Vérifiez le fichier et relancez la demande.',
            )
            dialog.close()
            return
          }
          view.dispatch({
            changes: {
              from: snapshot.from,
              to: snapshot.to,
              insert: replacement,
            },
            userEvent: 'input.codex',
          })
          trigger.disabled = true
          trigger.textContent = 'Appliqué'
          dialog.close()
          if (innerWidth <= 760) document.body.classList.add('no-side')
          view.focus()
          note('Modification appliquée · Ctrl / ⌘ + Z pour annuler')
        },
        null,
        'primary',
      ),
    )
    panel.append(actions)
  }
  function copyCode(code) {
    return button(
      'Copier',
      async () => {
        await navigator.clipboard.writeText(code)
        note('Copié')
      },
      Copy,
    )
  }
  function insertCode(code) {
    return button(
      'Insérer',
      () => {
        if (!current()) return note('Ouvrez un fichier texte.')
        view.dispatch({
          ...view.state.replaceSelection(code),
          userEvent: 'input.codex',
        })
        view.focus()
      },
      Plus,
    )
  }
  function message(who, content, rich = false) {
    const box = document.createElement('article')
    box.className = who === 'Codex' ? 'assistant' : 'user'
    box.append(
      text('strong', who),
      rich ? markdown(content, copyCode, insertCode) : text('p', content),
    )
    log.append(box)
    box.scrollIntoView({ block: 'nearest' })
    return box
  }
  input.oninput = () => {
    input.style.height = 'auto'
    input.style.height = Math.min(160, input.scrollHeight + 3) + 'px'
  }
  input.onkeydown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !request) {
      e.preventDefault()
      $('composer').requestSubmit()
    }
  }
  $('composer').onsubmit = async (event) => {
    event.preventDefault()
    if (request) {
      request.abort()
      return
    }
    const question = input.value.trim()
    if (!question || !token) return
    const partial = scope.value === 'selection',
      file = scope.value === 'none' ? null : current()
    const { doc, selection } = view.state
    if (file && sensitive(file.path))
      return error('Fichier sensible. Sélectionnez Sans code.')
    if (
      (mode === 'edit' && !file && !files.some((f) => f.n)) ||
      (partial && selection.main.empty)
    )
      return error('Vérifiez le contexte choisi.')
    const from = partial ? selection.main.from : 0,
      to = partial ? selection.main.to : doc.length
    if (file && to - from > 60000)
      return error('Sélectionnez un extrait de 60 000 caractères maximum.')
    const code = file ? doc.sliceString(from, to) : '',
      path = file?.path || ''
    const snapshot = { file, doc, path, from, to, code, partial }
    const controller = (request = new AbortController())
    const kind = mode
    error()
    context()
    input.readOnly = true
    const attached = files.slice(),
      history = $('includeThread').checked ? turns.slice() : []
    const user = message(
      'Vous' + (file ? ' · ' + path + (partial ? ' (sélection)' : '') : ''),
      question,
    )
    if (attached.length)
      user.append(text('small', attached.map((f) => f.name).join(' · ')))
    const pending = message('Codex', 'Analyse en cours…')
    pending.classList.add('pending')
    try {
      const attachments = await Promise.all(
        attached.map(async (f) => {
          const body = await f.text()
          if (body.includes('\0'))
            throw Error('Joignez uniquement des fichiers texte.')
          return { name: f.name, body, editable: Boolean(f.n) }
        }),
      )
      if (JSON.stringify({ attachments, history }).length > 100000)
        throw Error(
          'Contexte trop long. Retirez les échanges précédents ou une pièce jointe.',
        )
      const answer = await call(
        'ask',
        {
          question,
          mode: kind,
          path,
          code,
          attachments,
          history,
          multi: kind === 'edit' && !partial && attached.some((f) => f.n),
        },
        token,
        controller.signal,
      )
      if (request !== controller) return
      const box = message('Codex', answer.message, true)
      turns.push({ question, answer: answer.message })
      $('includeHistory').hidden = false
      $('includeThread').checked = false
      files = []
      $('mentions')?.replaceChildren()
      $('attachments').replaceChildren()
      input.style.height = ''
      input.value = ''
      const copy = button(
        'Copier',
        async () => {
          await navigator.clipboard.writeText(
            answer.replacement ?? answer.message,
          )
          note('Copié')
        },
        Copy,
      )
      if (
        kind === 'edit' &&
        typeof answer.replacement === 'string' &&
        answer.replacement !== code
      ) {
        const trigger = button(
          'Voir les changements',
          () => review(snapshot, answer.replacement, trigger),
          null,
          'outline',
        )
        box.append(trigger)
      }
      if (
        kind === 'edit' &&
        Array.isArray(answer.changes) &&
        answer.changes.length
      )
        box.append(
          button(
            'Réviser les fichiers',
            () => reviewCodex(answer.changes, attached, snapshot),
            null,
            'outline',
          ),
        )
      box.append(copy)
      if (answer.replacement) box.append(insertCode(answer.replacement))
      box.scrollIntoView({ block: 'nearest' })
    } catch (e) {
      if (controller.signal.aborted) {
        if (request === controller) message('Codex', 'Demande interrompue.')
        return
      }
      if (e instanceof TypeError) {
        token = ''
        showSetup(true)
        error('Connexion perdue. Relancez le connecteur.')
      } else if (!token) error(e.message)
      else message('Codex', e.message)
    } finally {
      pending.remove()
      if (controller === request) {
        request = null
        input.readOnly = false
        context()
      }
    }
  }
  reset()
  showSetup(true)
  const suggestions = text('div', '')
  suggestions.id = 'mentions'
  input.before(suggestions)
  input.addEventListener('input', () => {
    suggestions.replaceChildren()
    const match = input.value.match(/(?:^|\s)@([^\s]*)$/)
    if (!match) return
    for (const path of paths()
      .filter((p) => p.toLowerCase().includes(match[1].toLowerCase()))
      .slice(0, 7)) {
      suggestions.append(
        button(path, async () => {
          await mention([path])
          input.value =
            input.value.slice(0, input.value.lastIndexOf('@')) +
            '@' +
            path +
            ' '
          suggestions.replaceChildren()
          input.focus()
        }),
      )
    }
  })
  return {
    context,
    reset,
    connected: () => !!token && enabled,
    attachProject(items) {
      const combined = [
        ...new Map([...files, ...items].map((f) => [f.name, f])).values(),
      ]
      if (combined.reduce((sum, f) => sum + f.size, 0) > 60000)
        throw Error('Contexte limité à 60 Ko.')
      files = combined
      attachments()
      showSetup(false)
      context()
      input.focus()
    },
  }
}
