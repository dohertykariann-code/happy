import { describe, expect, it } from 'vitest';
import { deriveBashPermissionPrefix, matchesBashPermissionPrefix } from './bashPermission';

describe('deriveBashPermissionPrefix', () => {
    it.each([
        ['git status --short', 'git status'],
        ['git log --oneline -5', 'git log'],
        ['ls -la', 'ls'],
        ['git log --oneline 2>&1', 'git log'],
    ])('derives %s as %s', (command, expected) => {
        expect(deriveBashPermissionPrefix(command)).toBe(expected);
    });

    it.each([
        'rm -rf x',
        'curl https://example.com',
        'git status && rm -rf x',
        'git status | cat',
        'FOO=bar git status',
        'git --version',
        'timeout 10 rm -rf x',
        'nohup rm -rf x',
        'nice rm -rf x',
        'time rm -rf x',
        'command rm -rf x',
        'perl script.pl',
        'sed -i s/a/b/ file',
        'tee out.txt',
        'awk {print} file',
        '/bin/rm -rf x',
        'git log > out.txt',
    ])('keeps unsafe or ambiguous commands exact-only: %s', (command) => {
        expect(deriveBashPermissionPrefix(command)).toBeUndefined();
    });
});

describe('whole tool families mix safe and unsafe forms, so they stay exact-only', () => {
    it.each([
        'git config --get user.name',
        'git push origin main',
        'git branch -D old',
        'docker run --rm hello-world',
        'gh api repos/x/y',
        'npm run build',
        'npm install left-pad',
        'npx some-package',
        'node script.mjs',
        'python3 x.py',
        'kubectl get pods',
        'git fetch origin +refs/heads/main:refs/heads/main',
        'npm test -- --reporter-options output=x',
        'file -C -m magic',
    ])('%s', (command) => {
        expect(deriveBashPermissionPrefix(command)).toBeUndefined();
    });
});

describe('commands that can write files or run programs stay exact-only', () => {
    it.each(['sort -o out.txt in.txt', 'uniq in.txt out.txt', 'tree -o out.txt', 'rg --pre ./run.sh x'])('%s', (command) => {
        expect(deriveBashPermissionPrefix(command)).toBeUndefined();
    });
});

describe('matchesBashPermissionPrefix', () => {
    it('rejects composed commands against a safe prefix', () => {
        expect(matchesBashPermissionPrefix('git status && rm -rf x', 'git status')).toBe(false);
    });

    it('does not treat a longer command word as a prefix match', () => {
        expect(matchesBashPermissionPrefix('git statusx', 'git status')).toBe(false);
    });

    it('matches harmless output redirections but rejects file redirects', () => {
        expect(matchesBashPermissionPrefix('git log --oneline 2>&1', 'git log')).toBe(true);
        expect(matchesBashPermissionPrefix('git log --oneline > out.txt', 'git log')).toBe(false);
    });

    it.each([
        'git log --output=out.txt',
        'git diff --output out.txt',
        'git fetch --upload-pack=./evil origin',
        'git log --ext-diff',
        'git diff -o out.txt',
    ])('rejects options that write files or run programs: %s', (command) => {
        const prefix = command.split(' ').slice(0, 2).join(' ');
        expect(matchesBashPermissionPrefix(command, prefix)).toBe(false);
    });
});
