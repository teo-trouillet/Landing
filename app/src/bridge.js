// Serialized into the isolated, opaque-origin preview. No host capabilities here.
export function bridge(revision, startY) {
  const send = (data) => parent.postMessage({ ...data, revision }, '*')
  const log = (kind, args, src = '', line = 0) =>
    send({
      warn: kind === 'warn',
      error: kind === 'error',
      src,
      line,
      msg: args
        .map((x) => {
          try {
            return typeof x === 'object' ? JSON.stringify(x) : String(x)
          } catch {
            return String(x)
          }
        })
        .join(' ')
        .slice(0, 2000),
    })
  for (const name of ['log', 'warn', 'error', 'info'])
    console[name] = (...args) => log(name, args)
  addEventListener(
    'error',
    (e) =>
      log(
        'error',
        [e.message || 'Ressource inaccessible'],
        e.filename,
        e.lineno,
      ),
    true,
  )
  addEventListener('unhandledrejection', (e) => log('error', [e.reason]))
  let inspecting = false,
    highlight,
    scrolling = false
  const links = () =>
    Array.from(document.querySelectorAll('link[data-landing-sheet]'))
  addEventListener('load', () => {
    scrollTo(0, startY)
    send({
      ready: true,
      overflow: document.documentElement.scrollWidth > innerWidth,
    })
  })
  addEventListener('scroll', () => {
    if (!scrolling)
      requestAnimationFrame(() => {
        send({ scroll: scrollY })
        scrolling = false
      })
    scrolling = true
  })
  addEventListener('message', (e) => {
    const m = e.data
    if (e.source !== parent || m?.revision !== revision) return
    if (m.sheet)
      for (const link of links())
        if (link.dataset.landingSheet === m.sheet) link.href = m.url
    if (m.inspect !== undefined) {
      inspecting = m.inspect
      highlight?.remove()
    }
    if (m.style && highlight?.target)
      highlight.target.style.setProperty(m.style, m.value)
  })
  addEventListener(
    'pointermove',
    (e) => {
      if (!inspecting) return
      if (!highlight) {
        highlight = document.createElement('div')
        highlight.style.cssText =
          'position:fixed;pointer-events:none;z-index:2147483647;outline:1px solid #204fff;background:#204fff19'
      }
      const r = e.target.getBoundingClientRect()
      Object.assign(highlight.style, {
        left: r.left + 'px',
        top: r.top + 'px',
        width: r.width + 'px',
        height: r.height + 'px',
      })
      document.documentElement.append(highlight)
    },
    true,
  )
  addEventListener(
    'click',
    (e) => {
      if (!inspecting) return
      e.preventDefault()
      e.stopImmediatePropagation()
      inspecting = false
      highlight?.remove()
      const t = e.target,
        s = getComputedStyle(t),
        r = t.getBoundingClientRect()
      if (!highlight) highlight = document.createElement('div')
      highlight.target = t
      const selector = t.id
        ? '#' + CSS.escape(t.id)
        : t.localName +
          Array.from(t.classList, (c) => '.' + CSS.escape(c)).join('')
      send({
        inspect: true,
        selector,
        tag: t.localName,
        id: t.id,
        classes: Array.from(t.classList),
        at: t.dataset.landingSource || '',
        width: Math.round(r.width),
        height: Math.round(r.height),
        values: Object.fromEntries(
          [
            'color',
            'background-color',
            'font-size',
            'font-family',
            'padding',
            'margin',
            'border-radius',
            'display',
            'gap',
          ].map((k) => [k, s.getPropertyValue(k)]),
        ),
      })
    },
    true,
  )
}
