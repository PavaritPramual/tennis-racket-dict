import { defineConfig } from 'astro/config'
import react from '@astrojs/react'

const mode = process.env.RACKET_MODE === 'local' ? 'local' : process.env.RACKET_MODE === 'fixture' ? 'fixture' : 'approved'
export default defineConfig({
  output:'static', integrations:[react()], devToolbar:{enabled:false},
  outDir:process.env.RACKET_STAGE === '1' ? './.catalogue/build-'+mode
    : mode==='local' ? './.catalogue/preview' : './dist',
  publicDir:'./.catalogue/no-public-files',
  server:{host:'127.0.0.1', port:mode==='local' ? 4322 : 4321},
  vite:{envDir:false},
})
