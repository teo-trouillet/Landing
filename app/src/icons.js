const types = {
  html: 'html',
  htm: 'html',
  css: 'css',
  scss: 'css',
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'react',
  tsx: 'react',
  ts: 'typescript',
  vue: 'vue',
  lua: 'lua',
  py: 'python',
  json: 'json',
  md: 'markdown',
  mdx: 'markdown',
  markdown: 'markdown',
  svg: 'svg',
  xml: 'xml',
  pdf: 'pdf',
  zip: 'zip',
  java: 'java',
  c: 'c',
  cpp: 'cpp',
  php: 'php',
  rb: 'ruby',
  rs: 'rust',
  sql: 'database',
  go: 'go',
  yaml: 'yaml',
  yml: 'yaml',
  env: 'settings',
  toml: 'settings',
  ini: 'settings',
  cfg: 'settings',
}
const folders = {
  src: 'src',
  public: 'public',
  assets: 'resource',
  components: 'components',
  pages: 'layout',
  styles: 'css',
  scripts: 'scripts',
  images: 'images',
  fonts: 'font',
  config: 'config',
  tests: 'test',
  api: 'api',
  dist: 'dist',
  build: 'tools',
}
function asset(name) {
  const img = document.createElement('img')
  img.className = 'file-icon'
  img.alt = ''
  img.draggable = false
  img.src = 'icons/' + name + '.svg'
  return img
}
export function badge(path) {
  const name = path.split('/').pop().toLowerCase()
  if (name.startsWith('.git')) return asset('git')
  if (/^(package(-lock)?\.json|\.npmrc)$/.test(name)) return asset('npm')
  if (name.includes('.config.') || name.startsWith('.env'))
    return asset('settings')
  if (/\.(png|jpe?g|gif|webp|ico|avif|bmp)$/i.test(name)) return asset('image')
  return asset(
    Object.hasOwn(types, name.split('.').pop())
      ? types[name.split('.').pop()]
      : 'file',
  )
}
export function folderIcon(path, closed) {
  const name = path.split('/').pop().toLowerCase()
  return asset(
    'folder' +
      (Object.hasOwn(folders, name) ? '-' + folders[name] : '') +
      (closed ? '' : '-open'),
  )
}
