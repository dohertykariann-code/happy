// Only single-purpose, read-or-test subcommand pairs. A whole tool family
// (git config, docker run, gh api, npm install, ...) mixes harmless and
// state-changing forms, so one harmless approval must not cover it
// (independent Gemini review 2026-12-14). git push, git fetch (forced refspecs),
// npm/pnpm/yarn test (extra args reach the test runner) and file (-C writes)
// are left out on purpose.
const SAFE_TWO_WORD_PREFIXES = new Set([
    'git status', 'git log', 'git diff', 'git show',
    'git rev-parse', 'git ls-files',
    'launchctl list', 'brew list', 'pip list', 'pip3 list',
]);

// Options that make an otherwise read-only command write a file or run a
// program; a command carrying one never matches a remembered prefix.
const UNSAFE_OPTION = /(^|\s)(-o|--output|--exec|--upload-pack|--receive-pack|--ext-diff)(=|\s|$)/;

// sort (-o), uniq (output file arg), tree (-o) and rg (--pre runs a program)
// are deliberately absent: each can write a file or run another program.
const READ_ONLY_COMMANDS = new Set([
    'ls', 'cat', 'head', 'tail', 'grep', 'wc', 'echo', 'printf', 'pwd',
    'which', 'jq', 'diff', 'date', 'stat', 'du', 'df',
    'basename', 'dirname', 'realpath',
]);

const UNSAFE_SHELL_SYNTAX = /;|&&|\|\||\||`|\$\(|>|<|\r|\n/;
const LEADING_ENV_ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;
const HARMLESS_REDIRECTION = /\s(?:2>&1|2>\/dev\/null|>\/dev\/null|&>\/dev\/null|1>\/dev\/null)(?=\s|$)/g;

function stripHarmlessRedirections(command: string): string {
    return command.replace(HARMLESS_REDIRECTION, ' ').trim();
}

/**
 * Returns the safe command-family prefix to remember for a Bash approval.
 * Undefined means that this approval must remain an exact command only.
 */
export function deriveBashPermissionPrefix(command: string): string | undefined {
    const normalizedCommand = stripHarmlessRedirections(command);
    if (UNSAFE_SHELL_SYNTAX.test(normalizedCommand) || LEADING_ENV_ASSIGNMENT.test(normalizedCommand)) {
        return undefined;
    }

    const [firstWord, secondWord] = normalizedCommand.split(/\s+/);
    if (!firstWord || firstWord.includes('/')) {
        return undefined;
    }

    if (READ_ONLY_COMMANDS.has(firstWord)) {
        return firstWord;
    }

    const pair = secondWord ? `${firstWord} ${secondWord}` : '';
    return SAFE_TWO_WORD_PREFIXES.has(pair) ? pair : undefined;
}

/** Prefix approvals never authorize compound shell input or partial command words. */
export function matchesBashPermissionPrefix(command: string, prefix: string): boolean {
    const normalizedCommand = stripHarmlessRedirections(command);
    if (UNSAFE_SHELL_SYNTAX.test(normalizedCommand) || UNSAFE_OPTION.test(normalizedCommand) || !normalizedCommand.startsWith(prefix)) {
        return false;
    }

    const nextCharacter = normalizedCommand.charAt(prefix.length);
    return nextCharacter === '' || /\s/.test(nextCharacter);
}
