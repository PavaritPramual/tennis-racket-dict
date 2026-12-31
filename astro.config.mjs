import { defineConfig } from 'astro/config'
import react from '@astrojs/react'

const demo = process.env.RACKET_MODE === 'demo'
export default defineConfig({
  output:'static', integrations:[react()], devToolbar:{enabled:false},
  outDir:process.env.RACKET_STAGE === '1' ? './.catalogue/build-'+(demo?'demo':'approved')
    : demo ? './.catalogue/preview' : './dist',
  publicDir:'./.catalogue/no-public-files',
  server:{host:'127.0.0.1', port:demo ? 4322 : 4321},
  vite:{envDir:false},
})
