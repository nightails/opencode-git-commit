# opencode-git-commit

A local OpenCode plugin that adds a `git_commit` tool for creating git commits.

## Features

- Creates a commit from the currently staged changes
- Optionally stages all changes (`all: true`) or specific files (`files: [...]`)
- Amend the previous commit (`amend: true`), optionally keeping its message
- Preview a commit without touching the real index (`dryRun: true`)
- Checks OpenCode's `shell` permission rules before running `git add` / `git commit`

## Tool inputs

| Field | Type | Description |
| --- | --- | --- |
| `message` | `string` | Commit message. Required unless `amend` is `true`; omit with `amend` to keep the existing message. |
| `all` | `boolean` | Stage all changes with `git add -A` before committing. |
| `files` | `string[]` | Specific paths to stage before committing. |
| `amend` | `boolean` | Amend the previous commit. |
| `dryRun` | `boolean` | Preview the commit without staging or committing anything. |

`all` and `files` cannot be combined.

## Install

```sh
git clone git@github.com:nightails/opencode-git-commit.git ~/.config/opencode/plugins/git-commit
cd ~/.config/opencode/plugins/git-commit
npm install
```

Then reference the plugin in `~/.config/opencode/opencode.jsonc`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["./plugins/git-commit"]
}
```

## Notes

- The plugin requires `@opencode/plugin` (installed via `npm install`) and a local `git`.
- Dry runs use a temporary copy of the git index, so staging and committing are simulated without changing the repository.
- Permission approvals use the `shell` action with proposed saved patterns `git add *` and `git commit *`.

## License

[MIT](./LICENSE)
