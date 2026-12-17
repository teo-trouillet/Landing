import {formatWithCursor} from 'prettier/standalone'
import html from 'prettier/plugins/html'
import css from 'prettier/plugins/postcss'
import babel from 'prettier/plugins/babel'
import typescript from 'prettier/plugins/typescript'
import estree from 'prettier/plugins/estree'
import markdown from 'prettier/plugins/markdown'
window.formatLanding=(text,parser,cursorOffset,tabWidth)=>formatWithCursor(text,{
  parser,plugins:[html,css,babel,typescript,estree,markdown],cursorOffset,printWidth:80,tabWidth
})
