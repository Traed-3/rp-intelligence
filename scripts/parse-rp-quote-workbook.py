#!/usr/bin/env python3
"""
Read an RP customer Quote workbook - the classic "Sheet1" face or the current "Quote" tab
(numbered lines with QUANTITY / UNIT COST / MATERIAL or LABOR HOURS / LABOR RATE / TOTAL LABOR)
- and print the same JSON that scripts/import-rev19-quote.ts loads, so a quote that has no
REV19 work-up still lands in Billing with each line filed under its REV19 category.

The header block is found by its labels (CUSTOMER:, STORE, ATTN:, PROJECT DESCRIPTION: ...),
not by fixed cells, because the two layouts sit one row apart.

Materials (a quantity and a unit cost) go to categories 1-5 / 10 by their group header or
keywords; services (hours x rate) go to labor, lodging, equipment, subs, permits.
Every price on this sheet is already a sell price, so the document markups are all sent as
zero and a "Sub mark up 15%" row is kept as its own subcontractor line at the amount typed -
the sheet's author decides which subs it covers, and the importer must land on the same total.

The total the importer checks against is the sheet's PROPOSAL GRAND TOTAL. When the workbook
was never recalculated in Excel that cell is empty, so the total is added up here from the
typed quantity / unit cost / hours / rate cells instead.

    python3 scripts/parse-rp-quote-workbook.py "<workbook>.xlsx" > quote.json
"""
import datetime, json, os, re, sys
import openpyxl

def num(v):
    try: return float(v) if v not in (None, "") else None
    except (TypeError, ValueError): return None

def txt(v):
    if isinstance(v, (datetime.datetime, datetime.date)): return v.strftime("%Y-%m-%d")
    s = str(v).strip() if v is not None else ""
    return s or None

PN = re.compile(r"^\s*([A-Z0-9][A-Z0-9.\-/]{2,})\s+-\s+(.+)$", re.I)

def material_category(desc, group):
    d, g = desc.lower(), (group or "").lower()
    if "electrical" in g or re.search(r"\bthhn\b|\bwire\b|conduit|seal off|junction box|twisted pair|reducer|nipple|erickson|pull 90|union", d): return 1
    if "hard pip" in d: return 2
    if re.search(r"concrete|rebar|gravel|stone|backfill|sono tube", d): return 5
    if re.search(r"disposable|dot barrel|acetone|rags|gloves", d): return 10
    return 4

def service_line(desc):
    """Category + shape for an hours × rate row."""
    d = desc.lower()
    if "labor" in d: return 7
    if re.search(r"hotel|per ?diem|lodging", d): return 6
    if "permit" in d: return 12
    if re.search(r"equipment|fence", d): return 9
    if re.search(r"disposal fee", d) and "barrel" not in d: return 5
    if re.search(r"\bsub\b|sub mark ?up|vac truck|trip charge|fuel|barrel disposal|crompco|testing", d): return 11
    if re.search(r"sampling|inspection|budget", d): return 12
    return 9

def warn(msg): print(f"parse-rp-quote-workbook: {msg}", file=sys.stderr)

def main(path):
    wb = openpyxl.load_workbook(path, data_only=True)
    ws = wb["Quote"] if "Quote" in wb.sheetnames else wb.worksheets[0]

    # ── header block, by label ───────────────────────────────────────────────
    found = {}
    top = None                                                    # the BASIC INSTALLATION column-header row
    for r in range(1, min(ws.max_row, 60) + 1):
        a = (txt(ws.cell(r, 1).value) or "").upper()
        if a.startswith("BASIC INSTALLATION") and "TOTAL" not in a: top = r; break
        if a.startswith("PROJECT DESCRIPTION"): found["description"] = txt(ws.cell(r, 5).value)
        b = (txt(ws.cell(r, 2).value) or "").upper()
        if b.startswith("CUSTOMER"): found["customer"] = txt(ws.cell(r + 1, 2).value)
        if b.startswith("ATTN"): found["attn"] = txt(ws.cell(r, 3).value)
        k = (txt(ws.cell(r, 11).value) or "").upper()
        if k == "STORE": found["store"] = txt(ws.cell(r, 12).value)
        if k == "ADDRESS": found["address"] = txt(ws.cell(r, 12).value)
        if k.startswith("CITY"): found["csz"] = txt(ws.cell(r, 12).value)
        l = (txt(ws.cell(r, 12).value) or "").upper()
        if l.startswith("PROPOSAL DATE"): found["date"] = txt(ws.cell(r, 14).value)
        if l.startswith("CSR"): found["csr"] = txt(ws.cell(r, 14).value)
    if top is None: sys.exit("parse-rp-quote-workbook: no BASIC INSTALLATION block - this is not an RP quote face")
    store = found.get("store")
    m = re.match(r"^(.*?)\s*\((.+)\)\s*$", store or "")        # "SU-7415 (WOT0113306)" files under site SU-7415
    header = {
        "customer": found.get("customer"), "site_number": m.group(1) if m else store, "store_label": store,
        "facility_address": found.get("address"), "city_state_zip": found.get("csz"),
        "proposal_date": found.get("date"), "bid_due": None, "csr_number": found.get("csr"),
        "project_manager": None, "construction_manager": None, "foreman": None, "compiled_by": None,
        "signer_name": None, "signer_title": None,
    }
    attn, description = found.get("attn"), found.get("description")

    lines, section, group, labor_rate, extra_scope = [], "basic", None, None, []
    sales_tax = po = None; total = None; past_total = False
    material_sum = service_sum = 0.0                              # the sheet's own arithmetic, from typed cells
    for r in range(top + 1, ws.max_row + 1):
        a, b = txt(ws.cell(r, 1).value), txt(ws.cell(r, 2).value)
        A = (a or "").upper()
        if A.startswith("BASIC INSTALLATION") and "TOTAL" not in A: section = "basic"; continue
        if A.startswith("ADDITIONAL SCOPE") and ws.cell(r, 10).value == "MATERIAL":
            section = "additional"; group = None
            mm = re.search(r"ADDITIONAL SCOPE OF WORK(?: TOTAL)?:\s*(.+)$", a or "", re.I | re.S)
            if mm: extra_scope.append({"scope": "ADDITIONAL SCOPE OF WORK", "description": mm.group(1).strip()})
            continue
        if A.startswith("GRAND TOTAL"): section = None
        if A.startswith("PROFIT AND OVERHEAD"): po = num(ws.cell(r, 13).value) or 0
        if A.startswith("SALES TAX"): sales_tax = num(ws.cell(r, 13).value) or 0
        if A.startswith("PROPOSAL GRAND TOTAL"): total = num(ws.cell(r, 14).value); past_total = True; continue
        if past_total and b and not header["signer_name"] and ws.cell(r, 7).value not in (None, "DATE") and num(ws.cell(r, 1).value) is None:
            header["signer_name"] = b; header["signer_title"] = txt(ws.cell(r + 1, 2).value)
        if section is None or num(ws.cell(r, 1).value) is None or not b: continue
        qty, unit, hours, rate = num(ws.cell(r, 8).value), num(ws.cell(r, 9).value), num(ws.cell(r, 11).value), num(ws.cell(r, 12).value)
        if not (qty and unit) and not (hours and rate):
            group = b; continue                                     # a group header row like "Electrical material"
        if qty and unit: material_sum += qty * unit
        if hours and rate: service_sum += hours * rate
        m = PN.match(b)
        pn, desc = (m.group(1), m.group(2).strip()) if m else (None, b.strip())
        if qty and unit:
            cat = material_category(desc, group)
            lines.append({"section": section, "category": cat, "part_number": pn, "description": desc, "quantity": qty, "unit_cost": unit,
                          "markup_applies": cat == 5, "freight_per_unit": 0, "source_note": "Workbook price — VERIFY", "price_flag": "verify"})
        if hours and rate:
            cat = service_line(desc)
            if cat == 7:
                labor_rate = labor_rate or rate
                lines.append({"section": section, "category": 7, "day_label": "ALL DAYS", "description": desc.upper(), "men": 1, "hrs_each": hours, "labor_rate": rate, "crew": "construction", "source_note": "Workbook hours — break out by day", "price_flag": "verify"})
            else:
                lines.append({"section": section, "category": cat, "part_number": None, "description": desc, "quantity": hours, "unit_cost": rate, "markup_applies": False,
                              "source_note": "Workbook price — VERIFY", "price_flag": "verify"})
    if total is None:
        sub = material_sum + service_sum
        total = round(sub + sub * (po or 0) + material_sum * (sales_tax or 0), 2)
        warn("the workbook has no saved formula results (never recalculated in Excel) - total added up from the typed cells instead")
    inputs = {"material_markup_pct": 0, "material_tax_pct": 0, "sub_markup_pct": 0, "labor_rate": labor_rate or 0,
              "contingency_pct": 0, "contingency_flat": 0, "profit_overhead_pct": po or 0, "sales_tax_pct": sales_tax or 0}
    print(json.dumps({"source_file": os.path.basename(path), "header": header, "attn": attn, "project_description": description,
                      "scope_rows": extra_scope, "inputs": inputs, "lines": lines, "workbook_total": total}, indent=2))

if __name__ == "__main__":
    main(sys.argv[1])
