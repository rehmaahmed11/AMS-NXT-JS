"""Rebuild documentation inventories without executing legacy tools or live routes.

Run from the repository root with the app dependencies installed:
    python tools/documentation_scan.py
    python tools/documentation_scan.py --runtime

Static mode reads tracked baseline files only. Runtime mode creates a disposable
TESTING app/database in a TemporaryDirectory; it never imports main or wsgi and
never sends a business mutation to an HTTP route. Historical SQLite snapshots
are opened read-only and immutable. No business rows or credential values are
included in the output. Review generated diffs before publishing documentation.
"""
from __future__ import annotations

import argparse
import ast
import collections
import csv
import hashlib
import inspect
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "appendices"
BASELINE_EXCLUDES = ("docs/", "deliverables/", "tools/documentation_")
ACTIVE_ROOTS = {"app", "blueprints", "models", "utils", "full_db_sync", "templates", "static", "tests", "tools"}
SECRET_WORDS = ("password", "secret", "token", "passphrase", "credential", "smtp_user", "smtp_from", "email")


def write_csv(name, rows, fields):
    OUT.mkdir(parents=True, exist_ok=True)
    with (OUT / name).open("w", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(stream, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(rows)


def write_json(name, value):
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / name).write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def expr(node):
    try:
        return ast.unparse(node)
    except Exception:
        return ""


def static_scan():
    tracked = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode().split("\0")
    paths = sorted(p for p in tracked if p and not p.startswith(BASELINE_EXCLUDES))
    manifest, modules, functions, routes, envs, templates, snapshots, archives, errors, test_inventory = ([] for _ in range(10))
    totals = collections.Counter()
    for relative in paths:
        path = ROOT / relative
        data = path.read_bytes()
        suffix = path.suffix.lower()
        top = relative.split("/")[0]
        historical = top in {"AMS_FULL_AUDIT_REPORT", "APPLICATION_AUDIT", "_EXTRA_2026-11-18", "OLD DATABASES WHICH WE NEED TO MIGRATE SAFELY IN NEW SCHEMA"}
        vendor = "/vendor/" in relative or relative.startswith("static/fonts/")
        kind = "historical evidence" if historical else "first-party application" if top in ACTIVE_ROOTS else "root configuration or documentation"
        text = None
        try:
            text = data.decode("utf-8") if b"\0" not in data[:4096] else None
        except UnicodeDecodeError:
            pass
        depth = "text indexed" if text is not None else "binary metadata and SHA-256"
        if suffix == ".py" and text is not None:
            totals["python_files_attempted"] += 1
            depth = "AST parsed; symbols/imports/decorators indexed"
            try:
                tree = ast.parse(text, filename=relative)
                defs = [n for n in ast.walk(tree) if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))]
                classes = [n for n in ast.walk(tree) if isinstance(n, ast.ClassDef)]
                imports = [expr(n) for n in ast.walk(tree) if isinstance(n, (ast.Import, ast.ImportFrom))]
                modules.append({"path": relative, "lines": len(text.splitlines()), "functions": len(defs), "classes": len(classes), "wildcard_imports": sum("import *" in i for i in imports), "historical": historical, "summary": (ast.get_docstring(tree) or "").split("\n\n")[0][:240], "imports": "; ".join(sorted(set(imports)))})
                if not historical:
                    for node in defs:
                        functions.append({"path": relative, "line": node.lineno, "symbol": node.name, "end_line": node.end_lineno, "summary": (ast.get_docstring(node) or "").split("\n\n")[0][:240], "decorators": "; ".join(expr(d) for d in node.decorator_list)})
                        if relative.startswith("tests/") and node.name.startswith("test_"):
                            test_inventory.append({"path": relative, "line": node.lineno, "test": node.name, "summary": (ast.get_docstring(node) or "").split("\n\n")[0][:240]})
                        for dec in node.decorator_list:
                            if isinstance(dec, ast.Call) and isinstance(dec.func, ast.Attribute) and dec.func.attr in {"route", "get", "post", "put", "delete", "patch"}:
                                routes.append({"path": relative, "line": node.lineno, "function": node.name, "declaration": expr(dec), "decorators": "; ".join(expr(d) for d in node.decorator_list)})
                    for node in ast.walk(tree):
                        if not isinstance(node, ast.Call):
                            continue
                        fn = expr(node.func)
                        if fn not in {"os.environ.get", "os.getenv", "environ.get", "os.environ.setdefault", "_env_flag"}:
                            continue
                        if not node.args or not isinstance(node.args[0], ast.Constant) or not isinstance(node.args[0].value, str):
                            continue
                        key = node.args[0].value
                        default = expr(node.args[1]) if len(node.args) > 1 else "not specified"
                        if any(w in key.lower() for w in SECRET_WORDS):
                            default = "[REDACTED / supply securely]"
                        elif key == "PUBLIC_BASE_URL":
                            default = "[source-specific host omitted; configure explicitly]"
                        envs.append({"variable": key, "path": relative, "line": node.lineno, "operation": fn, "default_expression": default})
                totals["python_files"] += 1
                totals["python_lines"] += len(text.splitlines())
            except SyntaxError as error:
                errors.append({"path": relative, "line": error.lineno, "message": error.msg})
                depth = "AST parse failed; text indexed"
        if suffix == ".html" and text is not None:
            import re
            templates.append({"path": relative, "lines": len(text.splitlines()), "historical": historical, "extends": "; ".join(re.findall(r"\{%\s*extends\s+['\"]([^'\"]+)", text)), "blocks": "; ".join(sorted(set(re.findall(r"\{%\s*block\s+(\w+)", text)))), "form_count": len(re.findall(r"<form\b", text, flags=re.I)), "script_count": len(re.findall(r"<script\b", text, flags=re.I))})
            depth = "template structure/forms/scripts indexed"
            totals["html_files"] += 1
        if suffix == ".amsdb":
            entry = {"path": relative, "sha256": hashlib.sha256(data).hexdigest(), "size_bytes": len(data)}
            if data.startswith(b"SQLite format 3\0"):
                with sqlite3.connect(path.resolve().as_uri() + "?mode=ro&immutable=1", uri=True) as con:
                    table_names = [r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
                    entry.update({"quick_check": con.execute("PRAGMA quick_check").fetchone()[0], "foreign_key_violation_count": sum(1 for _ in con.execute("PRAGMA foreign_key_check")), "table_count": len(table_names), "row_counts": {table: con.execute('SELECT COUNT(*) FROM "' + table.replace('"', '""') + '"').fetchone()[0] for table in table_names}, "journal_mode": con.execute("PRAGMA journal_mode").fetchone()[0]})
                depth = "read-only immutable SQLite integrity/schema/count scan; no business records exported"
            else:
                entry["format"] = "not a raw SQLite database; not opened"
            entry["unchanged_after_scan"] = hashlib.sha256(path.read_bytes()).hexdigest() == entry["sha256"]
            snapshots.append(entry)
        if suffix == ".zip":
            with zipfile.ZipFile(path) as archive:
                members = archive.infolist()
                archives.append({"path": relative, "member_count": len(members), "total_uncompressed_bytes": sum(m.file_size for m in members), "suffix_counts": dict(collections.Counter(Path(m.filename).suffix or "[no extension]" for m in members if not m.is_dir())), "database_member_count": sum(Path(m.filename).suffix.lower() in {".db", ".amsdb", ".sqlite", ".sqlite3"} for m in members), "review": "central-directory metadata only; not extracted or treated as active source"})
            depth = "ZIP central-directory metadata; not extracted/executed"
        if vendor:
            depth = "vendored dependency/font metadata and SHA-256; not first-party semantic review"
        manifest.append({"path": relative, "kind": kind, "bytes": len(data), "lines": len(text.splitlines()) if text is not None else "", "sha256": hashlib.sha256(data).hexdigest(), "scan_method": depth})
        totals["tracked_files"] += 1
        totals["total_bytes"] += len(data)
        if text is not None:
            totals["text_files"] += 1
            totals["text_lines"] += len(text.splitlines())
        if top in {"app", "blueprints", "models", "utils", "full_db_sync"} and suffix == ".py":
            totals["runtime_python_files"] += 1
            totals["runtime_python_lines"] += len(text.splitlines()) if text is not None else 0
        if relative.startswith("tests/"):
            totals["test_files"] += 1
    write_csv("file-manifest.csv", manifest, ["path", "kind", "bytes", "lines", "sha256", "scan_method"])
    write_csv("python-modules.csv", modules, ["path", "lines", "functions", "classes", "wildcard_imports", "historical", "summary", "imports"])
    write_csv("source-symbols.csv", functions, ["path", "line", "end_line", "symbol", "summary", "decorators"])
    write_csv("route-declarations.csv", routes, ["path", "line", "function", "declaration", "decorators"])
    write_csv("environment-variables.csv", sorted(envs, key=lambda r: (r["variable"], r["path"], r["line"])), ["variable", "path", "line", "operation", "default_expression"])
    write_csv("templates.csv", templates, ["path", "lines", "historical", "extends", "blocks", "form_count", "script_count"])
    write_csv("test-functions.csv", test_inventory, ["path", "line", "test", "summary"])
    write_json("historical-snapshots.json", snapshots)
    write_json("archive-summary.json", archives)
    write_json("scan-summary.json", {"scan_date_utc": "2026-12-08", "baseline_commit": subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT).decode().strip(), "branch": subprocess.check_output(["git", "branch", "--show-current"], cwd=ROOT).decode().strip(), "scope": "Tracked application baseline, excluding docs/ and documentation tooling; installed dependencies and .git excluded", "counts": dict(totals), "unique_environment_variables": len({e["variable"] for e in envs}), "test_functions": len(test_inventory), "static_route_declarations": len(routes), "ast_parse_errors": errors, "limitations": ["Static indexing is not proof of semantic correctness or vulnerability absence.", "Archived ZIP members are metadata-only, not individually reviewed source.", "Historical database contents are not reproduced; counts and integrity checks only.", "No production, browser, SMTP, proxy or concurrency validation is performed by this script."]})
    print(json.dumps(dict(totals), indent=2))
    print(f"AST parse errors: {len(errors)}; route declarations: {len(routes)}; test functions: {len(test_inventory)}")


def runtime_scan():
    sys.path.insert(0, str(ROOT))
    with tempfile.TemporaryDirectory(prefix="ams-doc-scan-") as temp:
        base = Path(temp)
        os.environ.update({"APP_DB_PATH": str(base / "disposable.db"), "DB_HEALTH_SNAPSHOT_PATH": str(base / "health_snapshot.json"), "SECRET_KEY": "documentation-scan-not-for-deployment", "DEFAULT_ADMIN_USER": "DocumentationScanAdmin", "DEFAULT_ADMIN_PASSWORD": "disposable-scan-only-password", "AMS_SCHEMA_VERSION": "v44", "AMS_ENABLE_BACKGROUND_WORKERS": "0", "BACKUP_EMBEDDED_SCHEDULER": "0", "AMS_DAILY_BACKUP_SCHEDULER": "0", "AUTO_RECONCILE_ENABLED": "0", "BACKUP_DIR": str(base / "backups"), "UPLOAD_DIR": str(base / "uploads")})
        from app import create_app
        from models import db
        from app.services.constants import ENDPOINT_PERMISSION_MAP, BLUEPRINT_PERMISSION_PREFIXES
        app = create_app({"TESTING": True, "INSTANCE_PATH": str(base / "instance"), "ENABLE_BACKGROUND_WORKERS": False, "DAILY_BACKUP_SCHEDULER": False, "BACKUP_EMBEDDED_SCHEDULER": False, "UPLOAD_DIR": str(base / "uploads"), "BACKUP_DIR": str(base / "backups")})
        rows = []
        for rule in app.url_map.iter_rules():
            fn = app.view_functions.get(rule.endpoint)
            original = inspect.unwrap(fn) if fn else None
            try:
                source = Path(inspect.getsourcefile(original)).relative_to(ROOT).as_posix()
                line = inspect.getsourcelines(original)[1]
            except (ValueError, TypeError, OSError):
                source, line = "[framework/dynamic]", ""
            short = rule.endpoint.rsplit(".", 1)[-1]
            permission = ENDPOINT_PERMISSION_MAP.get(rule.endpoint) or ENDPOINT_PERMISSION_MAP.get(short) or BLUEPRINT_PERMISSION_PREFIXES.get(rule.endpoint.split(".", 1)[0])
            rows.append({"rule": rule.rule, "methods": ",".join(sorted(rule.methods - {"HEAD", "OPTIONS"})), "endpoint": rule.endpoint, "source": source, "line": line, "mapped_permission": " OR ".join(permission) if isinstance(permission, (tuple, list, set)) else permission or "[no central mapping; inspect local guards]"})
        rows.sort(key=lambda r: (r["rule"], r["methods"], r["endpoint"]))
        write_csv("runtime-routes.csv", rows, ["rule", "methods", "endpoint", "source", "line", "mapped_permission"])
        dictionary, entities = [], []
        with app.app_context():
            for table in db.metadata.sorted_tables:
                entities.append({"table": table.name, "columns": len(table.columns), "foreign_keys": "; ".join(f"{fk.parent.name} -> {fk.target_fullname}" for fk in table.foreign_keys), "constraints": "; ".join(type(c).__name__ + (f":{c.name}" if c.name else "") for c in table.constraints), "indexes": "; ".join(f"{i.name}({'unique' if i.unique else 'nonunique'}):" + ",".join(c.name for c in i.columns) for i in sorted(table.indexes, key=lambda i: str(i.name)))})
                for col in table.columns:
                    default = ""
                    if col.default is not None:
                        val = col.default.arg
                        default = "callable" if callable(val) else str(val)
                    if any(w in col.name.lower() for w in SECRET_WORDS):
                        default = "[sensitive column; defaults omitted]"
                    elif col.name in {"company_name", "company_address", "company_phone", "public_base_url"}:
                        default = "[source-code branding default omitted]"
                    dictionary.append({"table": table.name, "column": col.name, "type": str(col.type), "nullable": col.nullable, "primary_key": col.primary_key, "unique": bool(col.unique), "indexed": bool(col.index), "foreign_keys": "; ".join(fk.target_fullname for fk in col.foreign_keys), "python_default": default})
            with db.engine.connect() as con:
                from sqlalchemy import text
                physical_tables = [r[0] for r in con.execute(text("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"))]
                physical = {"tables": physical_tables, "table_count": len(physical_tables), "orm_table_count": len(db.metadata.tables), "extra_non_orm_tables": sorted(set(physical_tables) - set(db.metadata.tables)), "foreign_keys": con.execute(text("PRAGMA foreign_keys")).scalar(), "journal_mode": con.execute(text("PRAGMA journal_mode")).scalar(), "quick_check": con.execute(text("PRAGMA quick_check")).scalar(), "foreign_key_violation_count": len(con.execute(text("PRAGMA foreign_key_check")).fetchall()), "migration_files_recorded": con.execute(text("SELECT filename FROM migration_history ORDER BY filename")).scalars().all()}
            write_csv("data-dictionary.csv", dictionary, ["table", "column", "type", "nullable", "primary_key", "unique", "indexed", "foreign_keys", "python_default"])
            write_csv("entities.csv", entities, ["table", "columns", "foreign_keys", "constraints", "indexes"])
            write_json("runtime-summary.json", {"mode": "Disposable TESTING factory; ORM bootstrap plus automatic SQL migrations", "production_validation": False, "bootstrap_error": bool(app.config.get("AMS_BOOTSTRAP_ERROR")), "registered_blueprints": sorted(app.blueprints), "route_rules_including_aliases": len(rows), "unique_path_method_sets": len({(r["rule"], r["methods"]) for r in rows}), "unique_paths": len({r["rule"] for r in rows}), "physical_schema": physical})
            db.session.remove()
            db.engine.dispose()
        print(f"Runtime: {len(rows)} rules; {len(entities)} ORM tables; {len(dictionary)} columns")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runtime", action="store_true", help="also introspect a fresh isolated test app (requires app dependencies)")
    args = parser.parse_args()
    static_scan()
    if args.runtime:
        runtime_scan()


if __name__ == "__main__":
    main()
