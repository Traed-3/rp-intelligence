#!/bin/bash
# Load one quote workbook into Billing -> Quotes, picking the right parser for it.
#
#   scripts/import-quote.sh "<workbook>.xlsx"                      dry run: prints the face and checks the total
#   scripts/import-quote.sh "<workbook>.xlsx" --apply              writes the draft quote
#   scripts/import-quote.sh "<workbook>.xlsx" --apply --replace    re-import after the workbook changed
#
# A REV19 work-up (it has an RPS PRICE LIBRARY tab) goes through parse-rev19-workbook.py; anything
# else is read as a customer Quote sheet by parse-rp-quote-workbook.py. Other flags (--reprice,
# --force) pass straight through to import-rev19-quote.ts.
set -euo pipefail
[ $# -ge 1 ] || { echo "usage: scripts/import-quote.sh <workbook.xlsx> [--apply] [--replace] [--reprice] [--force]" >&2; exit 1; }
book="$1"; shift
here="$(cd "$(dirname "$0")" && pwd)"
json="$(mktemp -t rps-quote).json"
trap 'rm -f "$json"' EXIT
if python3 -c 'import sys, openpyxl; sys.exit(0 if "RPS PRICE LIBRARY" in openpyxl.load_workbook(sys.argv[1], read_only=True).sheetnames else 1)' "$book"; then
  python3 "$here/parse-rev19-workbook.py" "$book" > "$json"
else
  python3 "$here/parse-rp-quote-workbook.py" "$book" > "$json"
fi
cd "$here/.." && npx tsx scripts/import-rev19-quote.ts "$json" "$@"
