import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function rewriteLcov(lcov, workspacePrefix) {
  if (typeof lcov !== 'string' || lcov.length === 0) {
    throw new Error('Coverage report is empty');
  }

  const prefix = repositoryPrefix(workspacePrefix);
  let sawSource = false;
  const rewritten = lcov.split('\n').map((line) => {
    if (!line.startsWith('SF:')) {
      return line;
    }

    sawSource = true;
    return `SF:${repositoryPath(line.slice(3), prefix)}`;
  });

  if (!sawSource) {
    throw new Error('Coverage report has no source files');
  }

  return rewritten.join('\n');
}

function repositoryPrefix(prefix) {
  if (typeof prefix !== 'string' || prefix.length === 0 || prefix.includes('\\')) {
    throw new Error('Workspace prefix is required');
  }

  const normalized = prefix.replace(/^\.\//, '').replace(/\/$/, '');
  assertRepositoryPath(normalized, normalized);
  return normalized;
}

function repositoryPath(raw, prefix) {
  if (typeof raw !== 'string' || raw.length === 0 || raw.includes('\\')) {
    throw new Error(`Coverage path is not portable: ${raw}`);
  }

  const prefixSlash = `${prefix}/`;
  if (raw.startsWith('/')) {
    const marker = `/${prefixSlash}`;
    const index = raw.lastIndexOf(marker);
    if (index === -1) {
      throw new Error(`Absolute coverage path is outside ${prefix}: ${raw}`);
    }

    return assertRepositoryPath(raw.slice(index + 1), prefix);
  }

  if (raw === prefix || raw.startsWith(prefixSlash)) {
    return assertRepositoryPath(raw, prefix);
  }

  const relative = raw.startsWith('./') ? raw.slice(2) : raw;
  return assertRepositoryPath(`${prefixSlash}${relative}`, prefix);
}

function assertRepositoryPath(repoPath, prefix) {
  const parts = repoPath.split('/');
  if (parts.some((part) => part.length === 0 || part === '.' || part === '..')) {
    throw new Error(`Coverage path is not a repository path: ${repoPath}`);
  }

  if (repoPath !== prefix && !repoPath.startsWith(`${prefix}/`)) {
    throw new Error(`Coverage path is outside ${prefix}: ${repoPath}`);
  }

  return repoPath;
}

function assertFilesExist(lcov, root) {
  for (const line of lcov.split('\n')) {
    if (!line.startsWith('SF:')) {
      continue;
    }

    const repoPath = line.slice(3);
    if (!existsSync(join(root, repoPath))) {
      throw new Error(`Coverage path does not exist in the repository: ${repoPath}`);
    }
  }
}

function main() {
  const [source, prefix, dest] = process.argv.slice(2);
  if (!source || !prefix || !dest) {
    console.error(
      'usage: node scripts/prepare-codecov-lcov.mjs <lcov.info> <workspace-prefix> <dest>',
    );
    process.exit(1);
  }

  try {
    const rewritten = rewriteLcov(readFileSync(source, 'utf8'), prefix);
    assertFilesExist(rewritten, process.cwd());
    writeFileSync(dest, rewritten);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
