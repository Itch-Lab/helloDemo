#!/usr/bin/env node
import {login} from '../browser/profile.js'
const [cmd,url]=process.argv.slice(2)
try {
  if(cmd==='--help') console.log('acetate login <url>')
  else if(cmd==='--version') console.log('0.1.0')
  else if(cmd==='login'&&url) await login(url)
  else throw Error()
} catch { console.error('acetate --help 를 확인하세요');process.exitCode=1 }
