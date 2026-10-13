# Git Workflow Rule

- Pull remote updates before starting work if the working tree is clean.
- After completing a set of changes, stage only the files you changed or created, by name. Never run `git add .` or `git add -A`.
- Before staging, check `git status` and make sure nothing matches `.env*`, `database/backups/`, `*.sql` dumps, uploads, or other personal data.
- Write a descriptive commit message, but ask the user for confirmation before committing.
- Never push without the user's explicit confirmation in the current conversation.
