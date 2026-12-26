#!/usr/bin/env node
import { cli } from "../orchestrator/index.js";
import { communicate } from "../stages/communicator.js";
import { explore } from "../stages/explore.js";
import { scenario } from "../stages/finder.js";
import { script } from "../stages/narrator.js";
import { render } from "../renderer/index.js";
import { replay } from "../replay/index.js";
import { edit, review } from "../stages/post.js";
process.exitCode = await cli(process.argv.slice(2), {
  scenario,
  script,
  render,
  replay,
  "edit-plan": edit,
  review,
  brief: communicate,
  chat: communicate,
  "feature-map": (p) => explore(p),
  requirements: (p) => explore(p, true),
});
