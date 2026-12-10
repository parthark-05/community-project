// Import right after testEnv.js and before anything from src/. Makes a tiny fake frontend
// build and tells the backend to serve it, so hosting behaviour can be tested.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

export const dist = mkdtempSync(path.join(tmpdir(), 'kalasetu-dist-'))
mkdirSync(path.join(dist, 'assets'))
writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>KalaSetu test page</title><div id="root"></div>')
writeFileSync(path.join(dist, 'assets', 'app-abc123.js'), 'console.log("app")')
writeFileSync(path.join(dist, 'kalasetu-mark.svg'), '<svg xmlns="http://www.w3.org/2000/svg"></svg>')

process.env.SERVE_FRONTEND = 'true'
process.env.FRONTEND_DIST = dist
