import { Plugin } from "@opencode/plugin"
import { execFile } from "node:child_process"
import { copyFileSync, existsSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { promisify } from "node:util"

const run = promisify(execFile)

type Input = {
  message?: string
  all?: boolean
  files?: string[]
  amend?: boolean
  dryRun?: boolean
}

const formatCommand = (args: string[]) =>
  ["git", ...args]
    .map((arg) => (/^[A-Za-z0-9_./:@%+=-]+$/.test(arg) ? arg : JSON.stringify(arg)))
    .join(" ")

export default Plugin.define({
  id: "git-commit",
  async setup(ctx) {
    await ctx.tool.transform((editor) => {
      editor.add({
        name: "git_commit",
        description:
          "Create a git commit in the current project. Stages all changes when 'all' is true, or the listed 'files' first; otherwise commits what is already staged. Use 'amend' to amend the previous commit and 'dryRun' to preview without changing the repository.",
        input: {
          type: "object",
          properties: {
            message: {
              type: "string",
              description:
                "Commit message. Required unless 'amend' is true; omit it with 'amend' to keep the existing message.",
            },
            all: {
              type: "boolean",
              description: "Stage all changes with git add -A before committing",
            },
            files: {
              type: "array",
              items: { type: "string" },
              description: "Specific paths to stage before committing",
            },
            amend: {
              type: "boolean",
              description: "Amend the previous commit instead of creating a new commit",
            },
            dryRun: {
              type: "boolean",
              description: "Preview the commit without staging or committing anything",
            },
          },
          additionalProperties: false,
        },
        execute: async (rawInput, context) => {
          const input = rawInput as Input
          const message = input.message?.trim() || undefined
          if (!message && !input.amend) {
            throw new Error("Commit message is required unless amend is true")
          }
          if (input.all && input.files?.length) {
            throw new Error("Use either 'all' or 'files', not both")
          }

          const cwd = ctx.location.directory
          let gitEnv: NodeJS.ProcessEnv | undefined
          let tempDir: string | undefined

          const assertPermission = (command: string, save: string) =>
            ctx.permission.assert({
              sessionID: context.sessionID,
              agent: context.agent,
              source: { type: "tool", messageID: context.messageID, id: context.id },
              action: "shell",
              resources: [command],
              save: [save],
            })

          const git = async (args: string[]) => {
            try {
              return await run("git", args, { cwd, signal: context.signal, env: gitEnv })
            } catch (error) {
              const failure = error as { stdout?: string; stderr?: string; message?: string }
              const details = [failure.stdout, failure.stderr, failure.message]
                .filter(Boolean)
                .join("\n")
                .trim()
              throw new Error(details || `git ${args[0]} failed`)
            }
          }

          try {
            if (input.dryRun) {
              // Use a temporary copy of the index so dry-run staging does not touch the real index.
              tempDir = mkdtempSync(join(tmpdir(), "opencode-git-commit-"))
              const indexResult = await git(["rev-parse", "--git-path", "index"])
              const realIndex = resolve(cwd, indexResult.stdout.trim())
              const tempIndex = join(tempDir, "index")
              if (existsSync(realIndex)) copyFileSync(realIndex, tempIndex)
              gitEnv = { ...process.env, GIT_INDEX_FILE: tempIndex }
            }

            if (input.all || input.files?.length) {
              const addArgs = input.all ? ["add", "-A"] : ["add", "--", ...input.files!]
              await assertPermission(formatCommand(addArgs), "git add *")
              await git(addArgs)
            }

            const commitArgs = ["commit"]
            if (input.amend) commitArgs.push("--amend")
            if (input.dryRun) commitArgs.push("--dry-run")
            if (message) commitArgs.push("-m", message)
            else commitArgs.push("--no-edit")

            await assertPermission(formatCommand(commitArgs), "git commit *")
            const result = await git(commitArgs)
            const output = [result.stdout, result.stderr].filter(Boolean).join("\n").trim()
            return {
              content: output || (input.dryRun ? "Dry run completed." : "Committed changes."),
            }
          } finally {
            if (tempDir) rmSync(tempDir, { recursive: true, force: true })
          }
        },
      })
    })
  },
})
