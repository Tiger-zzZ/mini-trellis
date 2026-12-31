# Project journals

A journal is optional. To find a handoff by date, open the author's `.trellis/workspace/<name>/index.md` and follow the session number to its journal. For current rules and outstanding work, check the source document and the original plan.

To start your first journal, choose a directory name you can share with the project. For example, run `mini-trellis init -u "Alex Lee"` from the project root. The name and journal contents can appear in Git.

To record a dated event without creating a commit, run the following from the project root.

```bash
python3 ./.trellis/scripts/add_session.py --title "Short title" --summary "What changed and what remains" --no-commit
```
