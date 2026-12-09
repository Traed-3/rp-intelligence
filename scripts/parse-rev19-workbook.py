#!/usr/bin/env python3
"""
Read a filled-in RPS QUOTE TOOL (REV19) workbook and print it as JSON that
scripts/import-rev19-quote.ts can load into Billing.

Material, equipment, sub, permit and lodging lines are read from the RPS PRICE
LIBRARY tab (every row with a CAT number and a QTY above zero). Those cells are
typed values, so the workbook does not have to have been recalculated in Excel
first - a file saved by openpyxl has no formula results, and the breakdown tab
then reads as empty. Labor days and trip charges are typed on MATERIAL AND LABOR
BREAKDOWN and are read from there, with the header and INPUTS block.

The project description and ATTN come from the RP QUOTE TEMPLATE tab on older
files. That tab was retired 9/18/26; newer jobs keep the customer Quote sheet as
its own workbook beside the work-up, so pass it as the second argument (or leave
it off and the one "...Quote.xlsx" in the same folder is used). The sales tax
percent typed on that sheet comes across with it.

    python3 scripts/parse-rev19-workbook.py "<workbook>.xlsx" ["<customer quote>.xlsx"] > quote.json
"""
import datetime, glob, json, os, re, sys
import openpyxl

PINK = {"FFFCE4EC", "FFFFC7CE", "FFF4CCCC"}   # workbook "estimate / needs verified" fills

def num(v):
    try:
        return float(v) if v not in (None, "") else None
    except (TypeError, ValueError):
        return None

def txt(v):
    if isinstance(v, (datetime.datetime, datetime.date)): return v.strftime("%Y-%m-%d")
    s = str(v).strip() if v is not None else ""
    return s or None

def field(v):
    """A header value, with the blank template's '... NEEDED' placeholders read as empty."""
    s = txt(v)
    return None if s and s.upper().endswith("NEEDED") else s

def warn(msg): print(f"parse-rev19-workbook: {msg}", file=sys.stderr)

def find_face(path, given):
    """The customer Quote workbook filed beside the work-up, when there is exactly one."""
    if given: return given
    here = os.path.dirname(os.path.abspath(path))
    hits = [f for f in glob.glob(os.path.join(here, "*.xlsx"))
            if re.search(r"quote", os.path.basename(f), re.I) and not re.search(r"rev\s*19|starting quote", os.path.basename(f), re.I)
            and not os.path.basename(f).startswith("~") and os.path.abspath(f) != os.path.abspath(path)]
    return hits[0] if len(hits) == 1 else None

def main(path, face_path=None):
    wb = openpyxl.load_workbook(path, data_only=True)
    ws = wb["MATERIAL AND LABOR BREAKDOWN"]
    lib = wb["RPS PRICE LIBRARY"]

    # ── header + INPUTS block (fixed cells on the REV19 layout) ──────────────
    site = field(ws["C6"].value)
    m = re.match(r"^(.*?)\s*\((.+)\)\s*$", site or "")      # "11035 (CITGO)" files under site 11035
    header = {
        "customer": field(ws["C5"].value), "site_number": m.group(1) if m else site, "store_label": site,
        "facility_address": field(ws["C7"].value), "city_state_zip": field(ws["C8"].value),
        "proposal_date": field(ws["C9"].value), "bid_due": field(ws["C10"].value),
        "project_manager": field(ws["C11"].value), "construction_manager": field(ws["C12"].value), "foreman": field(ws["C13"].value),
        "compiled_by": field(ws["C14"].value), "csr_number": field(ws["C15"].value),
        "signer_name": txt(ws["C433"].value), "signer_title": txt(ws["C434"].value),
    }
    inputs = {
        "material_markup_pct": num(ws["D18"].value) or 0, "material_tax_pct": num(ws["D19"].value) or 0,
        "sub_markup_pct": num(ws["D20"].value) or 0, "labor_rate": num(ws["D21"].value) or 0,
        "contingency_pct": num(ws["D22"].value) or 0, "profit_overhead_pct": num(ws["D23"].value) or 0,
        "contingency_flat": 0, "sales_tax_pct": 0,
    }

    # ── priced lines: the price library, every row with a category and a quantity ──
    def flag(r, note):
        c = lib.cell(r, 4)
        rgb = c.fill.fgColor.rgb if c.fill is not None and c.fill.fill_type else None
        n = (note or "").upper()
        if rgb in PINK or n.startswith("ESTIMATE") or "NEEDS VERIFIED" in n: return "estimate"
        if "PRICE NEEDED" in n: return "price_needed"
        if "HELD HIGH" in n: return "held_high"
        return "verify" if "VERIFY" in n else "ok"

    lines, skipped = [], 0
    for r in range(1, lib.max_row + 1):
        cat = num(lib.cell(r, 1).value)
        if cat is None or int(cat) not in (1, 2, 3, 4, 5, 6, 9, 10, 11, 12): continue
        cat = int(cat)
        qty = num(lib.cell(r, 7).value)
        if not qty or qty <= 0:
            if isinstance(lib.cell(r, 7).value, str): skipped += 1      # a formula quantity with no saved result
            continue
        B, C, note = txt(lib.cell(r, 2).value), txt(lib.cell(r, 3).value), txt(lib.cell(r, 10).value)
        if not (B or C): continue
        cost = num(lib.cell(r, 4).value)
        if cat == 6:
            lines.append({"section": "basic", "category": 6, "description": " - ".join(x for x in (B, C) if x), "unit_cost": cost, "quantity": qty, "source_note": note})
            continue
        row = {"section": "basic", "category": cat, "part_number": B, "description": C or B, "unit_cost": cost, "quantity": qty,
               "source_note": note, "price_flag": "price_needed" if cost is None else flag(r, note)}
        if cat <= 4:
            row["freight_per_unit"] = num(lib.cell(r, 5).value) or 0
        else:
            row["markup_applies"] = (txt(lib.cell(r, 6).value) or "N").upper().startswith("Y")
        lines.append(row)
    if skipped: warn(f"{skipped} library row(s) have a formula quantity with no saved result and were left out - open and save the workbook in Excel, then run again")

    # ── labor days and trips: typed on the breakdown, between the CATEGORY 7 / 8 / 9 headers ──
    starts = {}
    for r in range(1, ws.max_row + 1):
        b = txt(ws.cell(r, 2).value)
        if b and re.fullmatch(r"CATEGORY \d+", b.upper()): starts[int(b.split()[1])] = r
    def crew(B): return "service" if (B or "").upper().startswith("SERVICE") else "construction"
    for cat in (7, 8):
        if cat not in starts: continue
        for r in range(starts[cat] + 1, starts.get(cat + 1) or ws.max_row):
            B, C = txt(ws.cell(r, 2).value), txt(ws.cell(r, 3).value)
            if (C or "").upper().startswith(("TOTAL CATEGORY", "CONSTRUCTION TEAM SUBTOTAL", "SERVICE TECHNICIAN SUBTOTAL")): continue
            if cat == 7:
                men, hrs = num(ws.cell(r, 5).value), num(ws.cell(r, 6).value)
                if not (men and hrs): continue
                lines.append({"section": "basic", "category": 7, "day_label": B, "description": C, "men": men, "hrs_each": hrs,
                              "labor_rate": num(ws.cell(r, 4).value), "crew": crew(B)})    # None = the document labor rate
            else:
                days, techs = num(ws.cell(r, 6).value), num(ws.cell(r, 7).value)
                if not (days and techs): continue
                lines.append({"section": "basic", "category": 8, "day_label": B, "description": C, "unit_cost": num(ws.cell(r, 4).value),
                              "travel_days": days, "techs": techs, "crew": crew(B), "source_note": txt(ws.cell(r, 11).value)})
    # Work-ups older than 9/18/26 typed lodging straight onto the breakdown instead of the library.
    if 6 in starts and not any(l["category"] == 6 for l in lines):
        for r in range(starts[6] + 1, starts.get(7) or ws.max_row):
            B, C, qty = txt(ws.cell(r, 2).value), txt(ws.cell(r, 3).value), num(ws.cell(r, 9).value)
            if not qty or (C or "").upper().startswith("TOTAL CATEGORY"): continue
            lines.append({"section": "basic", "category": 6, "description": " - ".join(x for x in (B, C) if x), "unit_cost": num(ws.cell(r, 4).value),
                          "quantity": qty, "source_note": txt(ws.cell(r, 11).value)})
    lines.sort(key=lambda l: l["category"])     # stable: library order is kept inside a category

    # ── the face: ATTN, project description, scope rows ──────────────────────
    attn = description = None
    scope_rows = []
    face_total = face_tax = None
    if "RP QUOTE TEMPLATE" in wb.sheetnames:
        face = wb["RP QUOTE TEMPLATE"]
        attn, description = txt(face["C17"].value), txt(face["E21"].value)
    else:
        face_path = find_face(path, face_path)
        if face_path:
            fs = openpyxl.load_workbook(face_path, data_only=True).worksheets[0]
            for r in range(1, 30):
                a, b = txt(fs.cell(r, 1).value), txt(fs.cell(r, 2).value)
                if b and b.upper().startswith("ATTN"): attn = txt(fs.cell(r, 3).value)
                if a and a.upper().startswith("PROJECT DESCRIPTION"): description = txt(fs.cell(r, 5).value)
            for r in range(30, fs.max_row + 1):
                a = txt(fs.cell(r, 1).value) or ""
                if a.upper().startswith("ADDITIONAL SCOPE OF WORK") and fs.cell(r, 10).value == "MATERIAL":
                    mm = re.search(r"ADDITIONAL SCOPE OF WORK(?: TOTAL)?:\s*(.+)$", a, re.I | re.S)
                    if mm: scope_rows.append({"scope": "ADDITIONAL SCOPE OF WORK", "description": mm.group(1).strip()})
                if a.upper().startswith("SALES TAX"): face_tax = num(fs.cell(r, 13).value)
                if a.upper().startswith("PROPOSAL GRAND TOTAL"): face_total = num(fs.cell(r, 14).value)
        else:
            warn("no RP QUOTE TEMPLATE tab and no customer Quote workbook found beside it - description and ATTN left blank")
    if "COST ESTIMATE" in wb.sheetnames:
        ce = wb["COST ESTIMATE"]
        for r in range(19, 21):
            s, d = txt(ce.cell(r, 1).value), txt(ce.cell(r, 3).value)
            if s or d: scope_rows.append({"scope": s or "", "description": d or ""})

    # ── what the workbook itself says the total is, for the importer to check against ──
    # The work-up never carries sales tax (INPUT D19 stays 0); it is quoted once, on the customer sheet, on
    # material only. When that sheet is there and calculated, quote the same tax and check against its total.
    workbook_total = num(ws["J430"].value)
    if face_tax and face_total is not None:
        inputs["sales_tax_pct"] = face_tax
        workbook_total = face_total
    if workbook_total is None:
        warn("the workbook has no saved formula results (it was never recalculated in Excel) - the total cannot be checked against it")

    print(json.dumps({"source_file": os.path.basename(path), "header": header, "attn": attn, "project_description": description,
                      "scope_rows": scope_rows, "inputs": inputs, "lines": lines, "workbook_total": workbook_total}, indent=2))

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
