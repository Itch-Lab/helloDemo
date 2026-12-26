#!/usr/bin/env node
import {cli} from '../orchestrator/index.js'
import {communicate} from '../stages/communicator.js'
import {explore} from '../stages/explore.js'
import {scenario} from '../stages/finder.js'
import {script} from '../stages/narrator.js'
process.exitCode=await cli(process.argv.slice(2),{scenario,script,brief:communicate,chat:communicate,'feature-map':p=>explore(p),requirements:p=>explore(p,true)})
