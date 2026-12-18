#!/usr/bin/env python3
"""Focused mutation runner for the Melofuse API and Web. See README.md."""
import argparse
import hashlib
import json
import os
import pathlib
import re
import runpy
import shutil
import signal
import subprocess
import sys
import tempfile
import time

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent

TIMEOUT = re.compile(r"Exceeded timeout of|Test timed out in|Hook timed out in")
COMPILE = re.compile(r"TS\d{4}:|Diagnostics|SyntaxError|Transform failed")
INFRA = re.compile(r"ECONNREFUSED 127\.0\.0\.1:(5432|6379)|Can't reach database|ENOSPC")
PROCESS_TIMEOUT = 420
TYPICAL_SECONDS_PER_MUTANT = 12
INFRA_URLS = ("POSTGRES_TEST_URL", "REDIS_TEST_URL")
INFRA_ENV = {"REQUIRE_POSTGRES_TESTS": "true", "REQUIRE_REDIS_TESTS": "true"}
SPEC_FILE = {
    "api": re.compile(r"^apps/api/src/.+\.spec\.ts$"),
    "web": re.compile(r"^apps/web/src/.+\.test\.tsx?$"),
}
SHARED_HARNESS = {
    "api": re.compile(r"^apps/api/(src/.+\.testing\.ts|package\.json|tsconfig[\w.]*\.json)$"),
    "web": re.compile(r"^apps/web/(src/.+\.testing\.tsx?|src/test/.+|vite\.config\.ts|tsconfig[\w.]*\.json)$"),
    "api and web": re.compile(r"^packages/contracts/src/"),
}

pending_restore = {}


def git(*args):
    return subprocess.run(
        ["git", "-C", str(ROOT), *args], check=True, capture_output=True, text=True
    ).stdout.strip()


def workspace_of(mutant):
    return mutant.get("workspace", "api")


def edits_of(mutant):
    return mutant.get("edits") or [mutant]


def target_of(mutant, edit):
    return f"apps/{workspace_of(mutant)}/src/{edit['file']}"


def load_catalog():
    return runpy.run_path(str(HERE / "catalog.py"))["MUTANTS"]


def mutate(mutant):
    originals, mutated = {}, {}
    for edit in edits_of(mutant):
        path = ROOT / target_of(mutant, edit)
        if not path.is_file():
            return None, f"{edit['file']}: file not found"
        originals.setdefault(path, path.read_bytes())
        text = mutated.get(path, originals[path].decode())
        count = text.count(edit["old"])
        if count != 1:
            return None, f"{edit['file']}: {count} matches, expected 1"
        mutated[path] = text.replace(edit["old"], edit["new"])
    return (originals, mutated), None


def spec_files():
    listed = git("ls-files", "--cached", "--others", "--exclude-standard", "--", "apps")
    return {
        workspace: [f for f in listed.splitlines() if pattern.match(f) and (ROOT / f).is_file()]
        for workspace, pattern in SPEC_FILE.items()
    }


def matches(workspace, pattern, path):
    return bool(re.search(pattern, path)) if workspace == "api" else pattern in path


def check(catalog):
    problems, seen, specs = [], set(), spec_files()
    for mutant in catalog:
        identifier, workspace = mutant["id"], workspace_of(mutant)
        if identifier in seen:
            problems.append(f"{identifier}: duplicated id")
        seen.add(identifier)
        _, reason = mutate(mutant)
        if reason:
            problems.append(f"{identifier}: {reason}")
        for pattern in mutant["tests"]:
            if not any(matches(workspace, pattern, spec) for spec in specs[workspace]):
                problems.append(f"{identifier}: no spec file matches '{pattern}'")
    return problems


def changed_files(base):
    merge_base = git("merge-base", base, "HEAD")
    tracked = git("diff", "--name-only", "--no-renames", merge_base)
    untracked = git("ls-files", "--others", "--exclude-standard")
    return sorted(set(tracked.splitlines()) | set(untracked.splitlines()))


def select(catalog, files):
    specs = {w: [f for f in files if p.match(f)] for w, p in SPEC_FILE.items()}

    def affected(mutant):
        workspace = workspace_of(mutant)
        return any(target_of(mutant, edit) in files for edit in edits_of(mutant)) or any(
            matches(workspace, pattern, spec)
            for pattern in mutant["tests"]
            for spec in specs[workspace]
        )

    notes = [
        f"{path} is shared by many tests: consider the full {scope} catalog"
        for scope, pattern in SHARED_HARNESS.items()
        for path in files
        if pattern.match(path)
    ]
    return [m for m in catalog if affected(m)], notes


def run(command, cwd, env=None):
    process = subprocess.Popen(
        command, cwd=cwd, env={**os.environ, **(env or {})},
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, start_new_session=True)
    try:
        output, _ = process.communicate(timeout=PROCESS_TIMEOUT)
        return process.returncode, output.decode(errors="replace")
    except subprocess.TimeoutExpired:
        os.killpg(process.pid, signal.SIGKILL)
        process.communicate()
        return None, "runner timeout"
    except BaseException:
        os.killpg(process.pid, signal.SIGKILL)
        raise


def run_tests(workspace, patterns, env):
    cwd = ROOT / "apps" / workspace
    with tempfile.TemporaryDirectory() as tmp:
        out = pathlib.Path(tmp) / "report.json"
        if workspace == "api":
            command = ["npx", "jest", *patterns, "--silent", "--maxWorkers=6",
                       "--json", "--outputFile", str(out)]
        else:
            command = ["npx", "vitest", "run", *patterns, "--maxWorkers=6",
                       "--reporter=json", f"--outputFile={out}"]
        code, output = run(command, cwd, env)
        if not out.exists():
            return {"verdict": "inconclusive", "reason": f"no report (exit {code}): {output[-400:]}"}
        report = json.loads(out.read_text())
    return judge(report)


def first_lines(message):
    clean = re.sub(r"\x1b\[[0-9;]*m", "", message)
    lines = [line.strip() for line in clean.split("\n") if line.strip()]
    return " | ".join(line for line in lines[:4] if not line.startswith("at "))[:400]


def judge(report):
    failed, timeouts, broken, files = [], [], [], set()
    for suite in report["testResults"]:
        name = suite["name"].split("/src/")[-1]
        assertions = [a for a in suite["assertionResults"] if a["status"] == "failed"]
        for assertion in assertions:
            message = "\n".join(assertion.get("failureMessages") or [])
            entry = {"file": name, "test": assertion["fullName"], "message": first_lines(message)}
            (timeouts if TIMEOUT.search(message.split("\n")[0]) else failed).append(entry)
            if INFRA.search(message):
                broken.append({"file": name, "message": first_lines(message)})
            files.add(name)
        if suite["status"] == "failed" and not assertions:
            broken.append({"file": name, "message": first_lines(suite.get("message") or "")})

    ran = report.get("numPassedTests", 0) + report.get("numFailedTests", 0)
    result = {"ran": ran, "failed": len(failed), "timeouts": len(timeouts), "files": sorted(files),
              "samples": failed[:3], "timeout_samples": timeouts[:3], "broken": broken[:3]}
    if any(COMPILE.search(b["message"]) for b in broken):
        result["verdict"] = "invalid"
    elif any(INFRA.search(b["message"]) for b in broken):
        result.update(verdict="inconclusive", reason="infrastructure")
    elif failed:
        result["verdict"] = "killed"
    elif timeouts or broken:
        result.update(verdict="inconclusive", reason="timeouts only" if timeouts else "suite did not run")
    elif ran == 0:
        result.update(verdict="inconclusive", reason="no tests ran")
    else:
        result["verdict"] = "passed"
    return result


def typechecks(workspace):
    config = "tsconfig.json" if workspace == "api" else "tsconfig.app.json"
    command = ["npx", "tsc", "--noEmit", "-p", config]
    if workspace == "web":
        command += ["--noUnusedLocals", "false", "--noUnusedParameters", "false"]
    code, output = run(command, ROOT / "apps" / workspace)
    return code == 0, output[:600]


def backup_directory():
    return pathlib.Path(git("rev-parse", "--absolute-git-dir")) / "mutation-backup"


def back_up(originals):
    for path, original in originals.items():
        copy = backup_directory() / path.relative_to(ROOT)
        copy.parent.mkdir(parents=True, exist_ok=True)
        copy.write_bytes(original)


def restore_all():
    for path, original in list(pending_restore.items()):
        path.write_bytes(original)
        if hashlib.sha256(path.read_bytes()).digest() != hashlib.sha256(original).digest():
            raise SystemExit(f"restore failed for {path}; originals are in {backup_directory()}")
        del pending_restore[path]
    shutil.rmtree(backup_directory(), ignore_errors=True)


def on_signal(*_):
    restore_all()
    sys.exit(130)


def evaluate(mutant, full_only):
    workspace = workspace_of(mutant)
    applied, reason = mutate(mutant)
    if reason:
        return {"status": "not_applied", "reason": reason}
    originals, mutated = applied
    env = INFRA_ENV if mutant.get("infra") else None

    back_up(originals)
    pending_restore.update(originals)
    try:
        for path, text in mutated.items():
            path.write_text(text)

        if workspace == "web":
            valid, output = typechecks(workspace)
            if not valid:
                return {"status": "invalid", "reason": output}

        scope, result = "full", None
        if not full_only:
            scope, result = "focused", run_tests(workspace, mutant["tests"], env)
        if full_only or result["verdict"] in ("passed", "inconclusive"):
            scope, result = "full", run_tests(workspace, [], env)

        status = result["verdict"]
        if status == "passed":
            status = "survived"
            valid, output = typechecks(workspace)
            if not valid:
                return {"status": "invalid", "reason": output}
        return {"status": status, "scope": scope,
                **{k: v for k, v in result.items() if k != "verdict"}}
    finally:
        restore_all()


def require_clean_start(selected):
    if backup_directory().exists():
        sys.exit(
            f"A previous run did not restore its files. Copy them back from {backup_directory()} "
            "(or discard it after checking the sources) and run again.")
    needs_infra = [m["id"] for m in selected if m.get("infra")]
    missing = [name for name in INFRA_URLS if not os.environ.get(name)]
    if needs_infra and missing:
        sys.exit(
            f"{', '.join(needs_infra)} need disposable services: set {' and '.join(missing)}. "
            "Without them the integration specs are skipped and the mutants look survived.")


def require_green_baseline(selected):
    for workspace in sorted({workspace_of(m) for m in selected}):
        chosen = [m for m in selected if workspace_of(m) == workspace]
        patterns = sorted({pattern for m in chosen for pattern in m["tests"]})
        env = INFRA_ENV if any(m.get("infra") for m in chosen) else None
        result = run_tests(workspace, patterns, env)
        if result["verdict"] != "passed":
            details = result.get("samples") or result.get("broken") or result.get("reason")
            sys.exit(f"The {workspace} tests do not pass without any mutant: {details}")


def parse_arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ids", nargs="*", help="mutant ids to run")
    parser.add_argument("--check", action="store_true", help="validate the catalog without running tests")
    parser.add_argument("--changed", nargs="?", const="origin/main", metavar="BASE",
                        help="mutants affected by the diff against BASE (default: origin/main)")
    parser.add_argument("--files", nargs="+", metavar="PATH", help="mutants affected by these files")
    parser.add_argument("--all", action="store_true", help="the whole catalog")
    parser.add_argument("--list", action="store_true", help="show the selection without running it")
    parser.add_argument("--full-only", action="store_true", help="skip the focused run")
    parser.add_argument("--out", type=pathlib.Path, help="write detailed results to this JSON file")
    arguments = parser.parse_args()
    modes = [arguments.check, arguments.changed is not None, bool(arguments.files),
             arguments.all, bool(arguments.ids)]
    if sum(modes) != 1:
        parser.error("choose exactly one of --check, --changed, --files, --all or mutant ids")
    return arguments


def main():
    arguments = parse_arguments()
    catalog = load_catalog()

    if arguments.check:
        problems = check(catalog)
        for problem in problems:
            print(f"mutation-catalog: {problem}", file=sys.stderr)
        if problems:
            sys.exit(1)
        print(f"mutation-catalog: {len(catalog)} mutants apply")
        return

    notes = []
    if arguments.all:
        selected = catalog
    elif arguments.ids:
        unknown = set(arguments.ids) - {m["id"] for m in catalog}
        if unknown:
            sys.exit(f"Unknown mutant ids: {', '.join(sorted(unknown))}")
        selected = [m for m in catalog if m["id"] in arguments.ids]
    else:
        files = arguments.files or changed_files(arguments.changed)
        selected, notes = select(catalog, files)

    for note in notes:
        print(f"note: {note}")
    minutes = round(len(selected) * TYPICAL_SECONDS_PER_MUTANT / 60)
    print(f"{len(selected)} mutants selected, roughly {minutes} min")
    if arguments.list:
        for mutant in selected:
            print(f"{mutant['id']:8} {mutant['invariant']}")
        return
    if not selected:
        return

    require_clean_start(selected)
    for signum in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP):
        signal.signal(signum, on_signal)
    require_green_baseline(selected)

    out = arguments.out
    results = json.loads(out.read_text()) if out and out.exists() else {}
    unresolved = []
    for mutant in selected:
        started = time.time()
        outcome = evaluate(mutant, arguments.full_only)
        results[mutant["id"]] = {
            "area": mutant["area"], "invariant": mutant["invariant"],
            "workspace": workspace_of(mutant), **outcome,
            "seconds": round(time.time() - started, 1)}
        if out:
            out.write_text(json.dumps(results, indent=1, ensure_ascii=False))
        if outcome["status"] != "killed":
            unresolved.append(mutant["id"])
        print(f"{mutant['id']:8} {outcome['status']:12} {outcome.get('scope', ''):7} "
              f"failed={outcome.get('failed', '-'):<4} {mutant['invariant']}", flush=True)

    if unresolved:
        sys.exit(f"Not killed: {', '.join(unresolved)}")


if __name__ == "__main__":
    main()
