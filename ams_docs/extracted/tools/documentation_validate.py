#!/usr/bin/env python3
"""Record isolated AMS documentation probes; never use a live database.

All app/database/upload/backup paths are overridden into a TemporaryDirectory,
workers are disabled before imports, and only synthetic login + selected GETs
are sent. The maintenance CLI is invoked with --help only. Known defects are
recorded as observations, not repaired or silently treated as production-safe.
Run from an approved developer environment: python tools/documentation_validate.py
"""
from __future__ import annotations

import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "docs" / "appendices" / "validation-probes.json"


def main() -> int:
    sys.path.insert(0, str(ROOT))
    results = []
    with tempfile.TemporaryDirectory(prefix="ams-documentation-probes-") as directory:
        base = Path(directory)
        os.environ.update({
            "APP_DB_PATH": str(base / "fresh.db"),
            "DB_HEALTH_SNAPSHOT_PATH": str(base / "health.json"),
            "SECRET_KEY": "disposable-documentation-validation-only",
            "DEFAULT_ADMIN_USER": "DocProbeAdmin",
            "DEFAULT_ADMIN_PASSWORD": "disposable-probe-only-not-for-deployment",
            "AMS_SCHEMA_VERSION": "v44",
            "AMS_ENABLE_BACKGROUND_WORKERS": "0",
            "BACKUP_EMBEDDED_SCHEDULER": "0",
            "AMS_DAILY_BACKUP_SCHEDULER": "0",
            "AUTO_RECONCILE_ENABLED": "0",
            "AUTO_RECONCILE_FIX": "0",
            "MIGRATIONS_DIR": str(ROOT / "app" / "migrations"),
            "MIGRATIONS_ALLOW_DESTRUCTIVE": "0",
            "SQLITE_JOURNAL_MODE": "WAL",
            "ALLOW_EMPTY_DB": "1",
            "PUBLIC_BASE_URL": "",
            "BACKUP_DIR": str(base / "backups"),
            "UPLOAD_DIR": str(base / "uploads"),
            "MAINTENANCE_TEMP_DIR": str(base / "maintenance-temp"),
        })
        from app import create_app
        from models import db
        from sqlalchemy import text

        config = {
            "TESTING": False,
            "INSTANCE_PATH": str(base / "instance"),
            "ENABLE_BACKGROUND_WORKERS": False,
            "DAILY_BACKUP_SCHEDULER": False,
            "BACKUP_EMBEDDED_SCHEDULER": False,
            "UPLOAD_DIR": str(base / "uploads"),
            "BACKUP_DIR": str(base / "backups"),
        }
        app = create_app(config)
        with app.app_context():
            mode = db.session.execute(text("PRAGMA journal_mode")).scalar()
            integrity = db.session.execute(text("PRAGMA integrity_check")).scalar()
            migrations = db.session.execute(text("SELECT count(*) FROM migration_history")).scalar()
            db.session.remove()
            db.engine.dispose()

        web = app.test_client()
        login = web.get("/login")
        no_token = web.post("/login", data={"username": "invalid", "password": "invalid"})
        with web.session_transaction() as session:
            csrf_token = session["_csrf_token"]
        signed_in = web.post("/login", data={
            "username": "DocProbeAdmin",
            "password": "disposable-probe-only-not-for-deployment",
            "_csrf_token": csrf_token,
        })
        checks = {url: web.get(url).status_code for url in [
            "/", "/settings", "/accounts/", "/inventory/stock_summary",
            "/direct_sales", "/bookings", "/grn", "/system_report",
            "/root/recovery", "/tenants",
        ]}
        results.append({
            "id": "VAL-BOOT",
            "scope": "Disposable non-TESTING factory and selected empty-state pages only",
            "integrity_check": integrity, "initial_journal_mode": mode,
            "migration_history_rows": migrations,
            "login_get": login.status_code,
            "csrf_missing_token": no_token.status_code,
            "login_with_csrf": signed_in.status_code,
            "page_statuses": checks,
            "bootstrap_error": bool(app.config.get("AMS_BOOTSTRAP_ERROR")),
        })
        with app.app_context():
            db.session.remove()
            db.engine.dispose()

        os.environ["SQLITE_JOURNAL_MODE"] = "DELETE"
        second_app = create_app(config)
        with second_app.app_context():
            actual = db.session.execute(text("PRAGMA journal_mode")).scalar()
            results.append({
                "id": "VAL-JOURNAL",
                "scope": "Reuse existing disposable WAL database with SQLITE_JOURNAL_MODE=DELETE",
                "configured_mode": second_app.config["SQLITE_JOURNAL_MODE"],
                "actual_mode": actual,
                "matches": second_app.config["SQLITE_JOURNAL_MODE"].lower() == actual.lower(),
            })
            db.session.remove()
            db.engine.dispose()

        from app.services.followup_access import (
            FOLLOWUP_EXTRA_NAMES, FOLLOWUP_FIRST_NAMES, FOLLOWUP_SURNAMES,
            is_followup_user,
        )
        # Derive the current source allowlist without publishing a person's name.
        if FOLLOWUP_EXTRA_NAMES:
            allowed_name = sorted(FOLLOWUP_EXTRA_NAMES)[0]
        else:
            allowed_name = sorted(FOLLOWUP_FIRST_NAMES)[0] + " " + sorted(FOLLOWUP_SURNAMES)[0]
        synthetic_user = SimpleNamespace(is_authenticated=True, username=allowed_name, role="user")
        results.append({
            "id": "VAL-FOLLOWUP", "scope": "Pure predicate only, not user provisioning",
            "allowlisted_non_admin_role_is_allowed": is_followup_user(synthetic_user),
        })
        cli = subprocess.run(
            [sys.executable, "tools/maintenance.py", "--help"], cwd=ROOT,
            capture_output=True, text=True, timeout=60, check=False,
        )
        results.append({
            "id": "VAL-MAINTENANCE-CLI",
            "command": "python tools/maintenance.py --help",
            "returncode": cli.returncode,
            "last_error_line": cli.stderr.strip().splitlines()[-1] if cli.stderr.strip() else "",
        })
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(results, indent=2))
    # Defect observations deliberately do not determine tool exit status.
    # Unexpected boot/access regressions do, without altering their evidence.
    expected_pages = {u: 404 if u in {"/root/recovery", "/tenants"} else 200 for u in checks}
    ok = (integrity == "ok" and not app.config.get("AMS_BOOTSTRAP_ERROR")
          and login.status_code == 200 and no_token.status_code == 400
          and signed_in.status_code == 302 and checks == expected_pages)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
