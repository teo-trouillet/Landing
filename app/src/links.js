import { relative } from './intelligence'
import { resolve } from './preview'
// Resolve relative references in the original tree, then adjust both ends of each link.
export function relink(files, changes, items) {
  const moved = new Map(
    changes.filter((item) => item.src && item.to).map((i) => [i.src, i.to]),
  )
  if (!moved.size) return []
  const plans = []
  for (const file of files) {
    const oldPath = changes.find((i) => i.to === file.path)?.src || file.path
    const after = file.text.replace(
      /(\b(?:src|href)\s*=\s*["']|\b(?:from|import)\s*["']|\b(?:require|import|url)\(\s*["']?)([^"'()?#\s]+)/gi,
      (all, prefix, path) => {
        if (/^(?:[a-z]+:|\/\/|\$|\{)/i.test(path)) return all
        if (
          /^(?:import|from|require)/i.test(prefix) &&
          !path.startsWith('.') &&
          !path.startsWith('/')
        )
          return all
        const before = resolve(oldPath, path)
        const target = moved.get(before) || before
        if ((oldPath === file.path && target === before) || !items.has(target))
          return all
        let next = path.startsWith('/')
          ? '/' + target
          : relative(file.path, target)
        if (!path.startsWith('.') && !/^(?:import|from|require)/i.test(prefix))
          next = next.replace(/^\.\//, '')
        return (
          prefix +
          next
            .split('/')
            .map((s) => encodeURIComponent(s).replaceAll("'", '%27'))
            .join('/')
        )
      },
    )
    if (after !== file.text) plans.push({ ...file, after })
  }
  return plans
}
