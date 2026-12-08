# Next actions

Next: play the built game and complete the human review.
  Dev server: http://127.0.0.1:5173 (already running; start with `npm run dev` if stopped)
  Notes template: docs/reviews/final-play-notes.template.md
  Record observations in: docs/reviews/final-play-notes.md

Approve (human operator only, never an agent):
  cd .agents/skills/forge-workflow-engine
  npm run workflow-engine -- approve-task FX-REVIEW \
    --repo /home/mcfuzzysquirrel/Projects/tic-tac-boom \
    --reviewer "<your name>" \
    --evidence docs/reviews/final-play-notes.md \
    --confirm-human-review

Resume the build after approval:
  forge-launcher engine-run --repo /home/mcfuzzysquirrel/Projects/tic-tac-boom --harness freehand --yes
