import Papa from 'papaparse'
import { entries } from './zip'

export async function inspectFile(
  path,
  { read, node, modal, panel, button, dialog, review, n, download, ask },
) {
  const suffix = path.split('.').pop().toLowerCase()
  const blob = await read(path)
  if (!blob) return
  const before = n.text
  const box = node('div', 'wideTool'),
    content = node('div', 'groupResults viewer'),
    actions = node('div', 'toolRow')
  modal(path)
  panel.append(box)
  box.append(actions, content)
  function save(after) {
    if (before !== after)
      review(
        [{ path, n, text: before, after }],
        'Comparer avant enregistrement',
      )
    else dialog.close()
  }
  if (suffix === 'json') {
    const value = JSON.parse(before)
    function branch(key, obj) {
      if (obj === null || typeof obj !== 'object')
        return node('div', 'leaf', key + ' · ' + JSON.stringify(obj))
      const el = node('details')
      el.append(node('summary', '', key + ' · ' + Object.keys(obj).length))
      el.ontoggle = () => {
        if (!el.open || el.children.length > 1) return
        for (const [k, v] of Object.entries(obj)) el.append(branch(k, v))
      }
      return el
    }
    const root = branch('Document', value)
    content.append(root)
    root.open = true
  } else if (suffix === 'csv' || suffix === 'tsv') {
    const result = Papa.parse(before, {
      delimiter: suffix === 'tsv' ? '\t' : '',
    })
    if (result.errors.some((e) => e.type === 'Quotes'))
      throw Error('Guillemets CSV non valides.')
    const table = node('table')
    if (result.data.reduce((a, r) => a + r.length, 0) > 20000)
      throw Error('Plus de 20 000 cellules. Utilisez le mode texte.')
    for (const row of result.data) {
      const tr = table.insertRow()
      row.forEach((v, i) => {
        const input = node('textarea')
        input.rows = 1
        input.value = v
        input.oninput = () => (row[i] = input.value)
        tr.insertCell().append(input)
      })
    }
    content.append(table)
    actions.append(
      button(
        'Comparer les modifications',
        () =>
          save(
            Papa.unparse(result.data, {
              delimiter: result.meta.delimiter,
              newline: '\n',
            }),
          ),
        null,
        'primary',
      ),
    )
  } else if (suffix === 'zip') {
    for (const [name, item] of await entries(blob)) {
      if (item.dir) continue
      content.append(
        button(name + ' · ' + item.blob.size + ' octets', () =>
          download(item.blob, name.split('/').pop()),
        ),
      )
    }
  } else if (/^\.env(?:\.|$)/.test(path.split('/').pop())) {
    for (const line of before.split('\n')) {
      const m = line.match(/^\s*(?:export +)?([\w.-]+)\s*=(.*)$/)
      if (!m) continue
      const field = node('input')
      field.type = 'password'
      field.readOnly = true
      field.value = m[2]
      field.autocomplete = 'off'
      const row = node('label', 'property', m[1])
      row.append(field)
      content.append(row)
    }
    actions.append(
      button('Afficher / masquer les valeurs', () =>
        content
          .querySelectorAll('input')
          .forEach(
            (el) => (el.type = el.type === 'text' ? 'password' : 'text'),
          ),
      ),
    )
  } else {
    const url = URL.createObjectURL(
      blob.slice(
        0,
        blob.size,
        suffix === 'pdf' ? 'application/pdf' : blob.type,
      ),
    )
    dialog.addEventListener('close', () => URL.revokeObjectURL(url), {
      once: true,
    })
    if (suffix === 'pdf') {
      const pdf = node('iframe')
      pdf.src = url
      pdf.title = path
      pdf.style.height = '51vh'
      content.append(pdf)
    } else if (/^(woff2?|otf|ttf)$/.test(suffix)) {
      const family = 'LandingPreview' + Date.now()
      const font = await new FontFace(family, 'url(' + url + ')').load()
      document.fonts.add(font)
      dialog.addEventListener('close', () => document.fonts.delete(font), {
        once: true,
      })
      const sample = node('textarea')
      sample.value = 'Bienvenue sur Landing\nAa Bb Cc 0123456789'
      sample.style.font = '34px ' + family
      content.append(sample)
    } else {
      const img = node('img'),
        info = node('span'),
        slider = node('input')
      img.src = url
      img.alt = path
      slider.type = 'range'
      slider.min = 10
      slider.max = 400
      slider.value = 100
      slider.oninput = () => {
        img.style.width = (img.naturalWidth * slider.value) / 100 + 'px'
        info.textContent =
          img.naturalWidth +
          ' × ' +
          img.naturalHeight +
          ' · ' +
          blob.size +
          ' octets · ' +
          slider.value +
          ' %'
      }
      img.onload = slider.oninput
      actions.append(info, slider)
      content.append(img)
    }
  }
}
