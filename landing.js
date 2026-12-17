const $ = selector => document.querySelector(selector);
const menu = $('#menu');
// Each link finishes its own roll even when the pointer leaves early.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
document.querySelectorAll('.nav-roll-link').forEach(link => {
  const roll = link.querySelector('.nav-roll');
  function playRoll() {
    if (reducedMotion.matches || roll.getAnimations({subtree:true}).length) return;
    for (const label of roll.children) {
      label.animate({translate: ['0 0%', '0 -100%']}, {
        duration: 340, easing: 'cubic-bezier(.22,.75,.25,1)'
      });
    }
  }
  link.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'touch') playRoll();
  });
  link.addEventListener('focus', () => {
    if (link.matches(':focus-visible')) playRoll();
  });
});

function setMenu(open) {
  menu.setAttribute('aria-expanded', open);
}
menu.onclick = () => setMenu(menu.getAttribute('aria-expanded') !== 'true');
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) setMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
    menu.focus();
  }
});

// Only static, local examples are shown. The preview does not run visitor code.
const examples = {
  html: [
    '<!doctype html>',
    '<html lang="en">',
    '  <head>',
    '    <title>My first site</title>',
    '    <link rel="stylesheet" href="style.css">',
    '  </head>',
    '  <body>',
    '    <h1>Hello, world!</h1>',
    '    <p>My first site is live.</p>',
    '  </body>',
    '</html>'
  ],
  css: [
    'body {',
    '  background: url(range.webp) center/cover;',
    '  color: #13151a;',
    '  text-align: center;',
    '  font-family: sans-serif;',
    '}',
    '',
    'h1 {',
    '  font-family: Georgia, serif;',
    '  font-size: 42px;',
    '}'
  ],
  lua: [
    '-- Browser example with Fengari',
    'local js = require("js")',
    'local window = js.global',
    'local document = window.document',
    '',
    'local function greet(name)',
    '  local title = document:querySelector("h1")',
    '  title.textContent = "Hello, " .. name .. "!"',
    'end',
    '',
    'greet("world")'
  ]
};
const tabs = document.querySelectorAll('[data-file]');
const editor = $('.editor');
const code = $('.code');
const preview = $('#preview');
const run = $('#run');
const feedback = $('#feedback');
let current = 'html';
function highlight(line) {
  const pattern = /(--.*)|("[^"]*"|#[\da-f]{3,6})|(<\/?[\w!]+|>|\b(?:local|function|end|body|h1)\b)|([\w-]+(?==|:)|\b(?:require|greet|querySelector)\b|\d+px)/g;
  const row = document.createElement('span');
  let offset = 0;
  for (const match of line.matchAll(pattern)) {
    const tag = document.createElement(['s','em','b','i'][match.slice(1).findIndex(Boolean)]);
    tag.textContent = match[0];
    row.append(line.slice(offset,match.index),tag);
    offset = match.index + match[0].length;
  }
  row.append(line.slice(offset));
  return row;
}
function showPreview(show) {
  preview.hidden = !show;
  code.hidden = show;
  run.setAttribute('aria-pressed', show);
  run.lastChild.textContent = show ? 'Back to code' : 'Live preview';
  run.querySelector('use').setAttribute('href',show ? '#close' : '#play');
  $('#copy-file').hidden = show;
}
function openFile(file) {
  current = file;
  tabs.forEach(tab => tab.setAttribute('aria-pressed',tab.dataset.file === file));
  const rows = examples[file].map(highlight);
  rows[file === 'html' ? 7 : 6].className = 'active';
  $('pre').replaceChildren(...rows);
  showPreview(false);
  code.scrollTo(0,0);
  feedback.textContent = '';
}
tabs.forEach(tab => tab.onclick = () => openFile(tab.dataset.file));
openFile(current);
run.onclick = () => showPreview(preview.hidden);
let timer;
$('#copy-file').onclick = async () => {
  clearTimeout(timer);
  try {
    await navigator.clipboard.writeText(examples[current].join('\n'));
    feedback.textContent = 'Copied!';
  } catch {
    const range = document.createRange();
    range.selectNodeContents($('pre'));
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    feedback.textContent = 'Use Ctrl/Cmd+C';
  }
  timer = setTimeout(() => feedback.textContent = '',2200);
};
const dialog = $('dialog');
const zoom = $('#zoom');
const frame = $('.hero-rectangle');
function resizeEditor(expand) {
  zoom.title = expand ? 'Close editor' : 'Expand editor';
  zoom.setAttribute('aria-label',zoom.title);
  zoom.querySelector('use').setAttribute('href',expand ? '#close' : '#expand');
  frame.style.height = expand ? frame.offsetHeight + 'px' : '';
  (expand ? dialog : frame).append(editor);
  if (expand) dialog.showModal();
  zoom.focus({preventScroll:true});
}
zoom.onclick = () => dialog.open ? dialog.close() : resizeEditor(true);
dialog.onclose = () => resizeEditor(false);
dialog.onclick = event => { if (event.target === dialog) dialog.close(); };

const choices = document.querySelectorAll('details');
const panels = document.querySelectorAll('.panel');
choices.forEach((choice,index) => {
  choice.querySelector('summary').onclick = event => {
    event.preventDefault();
    choices.forEach(other => other.open = other === choice);
    panels.forEach((panel,i) => panel.hidden = i !== index);
  };
});
