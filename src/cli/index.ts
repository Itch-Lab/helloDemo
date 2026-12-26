#!/usr/bin/env node
import {cli} from '../orchestrator/index.js'
import {communicate} from '../stages/communicator.js'
process.exitCode=await cli(process.argv.slice(2),{brief:communicate,chat:communicate})
