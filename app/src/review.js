import { marked } from 'marked'
import DOMPurify from 'dompurify'
import hljs from 'highlight.js/lib/core'
import js from 'highlight.js/lib/languages/javascript'
import ts from 'highlight.js/lib/languages/typescript'
import python from 'highlight.js/lib/languages/python'
import html from 'highlight.js/lib/languages/xml'
import css from 'highlight.js/lib/languages/css'
import json from 'highlight.js/lib/languages/json'
import bash from 'highlight.js/lib/languages/bash'
import { diffLines } from 'diff'

for (const [name, grammar] of Object.entries({
  javascript: js,
  typescript: ts,
  python,
  html,
  css,
  json,
  bash,
}))
  hljs.registerLanguage(name, grammar)
const el = (tag, value = '') => {
  const n = document.createElement(tag)
  n.textContent = value
  return n
}
export function markdown(source, copy, insert) {
  const root = el('div')
  root.className = 'answer'
  const safe = DOMPurify.sanitize(marked.parse(source), {
    ALLOWED_TAGS: [
      'p',
      'em',
      'strong',
      'ul',
      'ol',
      'li',
      'pre',
      'code',
      'br',
      'hr',
      'h1',
      'h2',
      'h3',
      'blockquote',
      'table',
      'thead',
      'tbody',
      'th',
      'tr',
      'td',
    ],
    ALLOWED_ATTR: ['class'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  })
  for (const node of safe.querySelectorAll('[class]')) {
    const lang = node.className.match(/^language-([a-z0-9+-]+)$/i)?.[1]
    node.removeAttribute('class')
    if (node.matches('pre > code') && lang) node.dataset.lang = lang
  }
  for (const code of safe.querySelectorAll('pre > code')) {
    const plain = code.textContent,
      lang = code.dataset.lang
    if (lang && hljs.getLanguage(lang) && plain.length < 60000)
      code.innerHTML = hljs.highlight(plain, { language: lang }).value
    const tools = el('div')
    tools.className = 'code-tools'
    tools.append(el('small', lang || 'Code'), copy(plain), insert(plain))
    code.parentNode.before(tools)
  }
  root.append(safe)
  return root
}
export function comparison(before, after, start) {
  const box = el('div'),
    total = el('div'),
    rows = el('div')
  rows.className = 'diff-lines'
  box.className = 'diff'
  let a = start,
    b = start,
    plus = 0,
    minus = 0
  const parts = diffLines(before, after, { timeout: 220 }) || [
    { removed: true, value: before },
    { added: true, value: after },
  ]
  for (const part of parts) {
    const lines = part.value.split('\n')
    if (lines.at(-1) === '') lines.pop()
    if (part.added) plus += lines.length
    if (part.removed) minus += lines.length
    for (let i = 0; i < lines.length; i++) {
      const row = el('div')
      if (!part.added && !part.removed && lines.length > 10 && i === 4) {
        const skip = lines.length - 8
        a += skip
        b += skip
        i += skip - 1
        row.textContent = '… ' + skip + ' lignes inchangées'
        row.className = 'omitted'
      } else {
        row.className = part.added ? 'added' : part.removed ? 'removed' : 'same'
        row.append(
          el('span', part.added ? '' : a++),
          el('span', part.removed ? '' : b++),
          el(
            'code',
            (part.added ? '+ ' : part.removed ? '− ' : '  ') + lines[i],
          ),
        )
      }
      rows.append(row)
    }
  }
  total.append(
    el('strong', '+ ' + plus + ' ajout' + (plus > 1 ? 's' : '')),
    el('strong', '− ' + minus + ' suppression' + (minus > 1 ? 's' : '')),
  )
  box.append(total, rows)
  return box
}
