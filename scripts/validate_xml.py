#!/usr/bin/env python3
"""Check that every XML file in the repository is well formed.

A malformed export is rejected by ServiceNow with an unhelpful message, so it is
worth catching here. Run it with `npm run validate`, or directly:

    python scripts/validate_xml.py
"""

import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SEARCH_DIRS = ["src", "dist"]


def main() -> int:
    files = sorted(
        path
        for directory in SEARCH_DIRS
        for path in (ROOT / directory).rglob("*.xml")
    )

    if not files:
        print("No XML files were found, which is not what this repo should look like.")
        return 1

    failures = 0
    for path in files:
        relative = path.relative_to(ROOT)
        try:
            ET.parse(path)
        except ET.ParseError as error:
            failures += 1
            print(f"FAIL {relative}: {error}")
        else:
            print(f"ok   {relative}")

    print(
        f"{len(files)} file(s) checked, {failures} malformed."
        if failures
        else f"{len(files)} file(s) checked, all well formed."
    )
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
