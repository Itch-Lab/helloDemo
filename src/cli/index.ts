#!/usr/bin/env node
import {cli} from '../orchestrator/index.js'
import {brief} from '../schemas/index.js'
process.exitCode=await cli(process.argv.slice(2),{brief:p=>{p.write('brief',brief(p.state.url))}})
