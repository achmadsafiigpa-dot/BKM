#!/usr/bin/env python3
"""Bangun private/master.json dari file Excel database (Absen / Inputan Gudang).

Pemakaian:
    python3 tools/build_master.py "Absen & Inputan Gudang Nov 2026.xlsx" private/master.json

Hasilnya DIIMPOR lewat menu Admin > Master Data. Jangan commit file ini ke repo publik
(berisi NIK & nama karyawan) - folder private/ sudah masuk .gitignore.
"""
import sys, re, json, datetime, collections, warnings
warnings.filterwarnings("ignore")
import openpyxl

src = sys.argv[1]
out = sys.argv[2] if len(sys.argv) > 2 else "private/master.json"
TODAY = datetime.date.today()

wb = openpyxl.load_workbook(src, read_only=True, data_only=True)
s = lambda v: ("" if v is None else str(v).strip())
divisi_of = lambda a: re.sub(r"\s*-\s*\d+$", "", s(a))

def gone(term):
    if isinstance(term, datetime.datetime): term = term.date()
    return isinstance(term, datetime.date) and term <= TODAY

# ---- Karyawan: Master KHL KHT + sheet Absen ------------------------------
emp = {}
ws = wb["Master KHL KHT"]
for r in ws.iter_rows(min_row=6, values_only=True):
    nik = s(r[4])
    if nik and not gone(r[7]):
        emp[nik] = [nik, s(r[5]).title() if s(r[5]).isupper() else s(r[5]), s(r[8]), divisi_of(r[9])]
ws = wb["Absen"]
for r in ws.iter_rows(min_row=6, values_only=True):
    nik = s(r[3])
    if nik and nik not in emp and not gone(r[7]):
        nm = s(r[4]); emp[nik] = [nik, nm.title() if nm.isupper() else nm, s(r[5]), divisi_of(r[10])]

# ---- Kemandoran (mandor -> anggota) ---------------------------------------
crews = collections.defaultdict(list)
mand = {}
for r in wb["Kemandoran"].iter_rows(min_row=2, values_only=True):
    nik, nm, mnik, mnm, front = map(s, r[:5])
    if not nik or not mnik: continue
    if nik not in emp: emp[nik] = [nik, nm, "", ""]
    if nik not in crews[mnik]: crews[mnik].append(nik)
    mand.setdefault(mnik, {"nik": mnik, "nama": mnm, "front": front})
# mandor dari Master (jabatan "Mandor ...")
for nik, e in list(emp.items()):
    if e[2].lower().startswith("mandor"):
        mand.setdefault(nik, {"nik": nik, "nama": e[1], "front": ""})
mandors = []
for nik, m in mand.items():
    e = emp.get(nik)
    div = e[3] if e and e[3] else ""
    if not div and crews.get(nik):
        c = collections.Counter(emp[x][3] for x in crews[nik] if emp.get(x) and emp[x][3])
        div = c.most_common(1)[0][0] if c else ""
    if e and e[1]: m["nama"] = e[1]
    mandors.append({**m, "divisi": div, "jabatan": e[2] if e else "Mandor"})
mandors.sort(key=lambda m: (m["divisi"], m["front"], m["nama"]))

# ---- Operasi (Opr Code) ---------------------------------------------------
ops, seen = [], set()
for r in wb["Costing Parameter Gatec"].iter_rows(min_row=3, values_only=True):
    code = r[8]
    if not isinstance(code, (int, float)): continue
    code = str(int(code))
    if code in seen: continue
    seen.add(code)
    ops.append([code, s(r[4]), s(r[5]), s(r[2]), s(r[3])])  # kode, desc(EN), desc(ID), sub proses, group

# ---- Paddock --------------------------------------------------------------
pad, seen = [], set()
for r in wb["Paddock"].iter_rows(min_row=2, max_col=12, values_only=True):
    pid = s(r[5])
    if not pid or pid in seen: continue
    seen.add(pid)
    luas = round(float(r[8]), 2) if isinstance(r[8], (int, float)) else 0
    pad.append([s(r[9]) or f"{s(r[3])}-{s(r[4])}", s(r[6]), luas, s(r[7]), f"{s(r[1])}-{s(r[2])}", pid])

# ---- Unit & implement -----------------------------------------------------
units, seen = [], set()
for r in wb["List Heavy Equipment"].iter_rows(min_row=6, max_col=14, values_only=True):
    k = s(r[7])
    if k and k not in seen:
        seen.add(k); units.append([k, s(r[2]), s(r[8])])
imps, seen = [], set()
for r in wb["List Implement"].iter_rows(min_row=3, max_col=4, values_only=True):
    k = s(r[2])
    if k and k not in seen:
        seen.add(k); imps.append([k, s(r[1])])

master = {
    "generated": datetime.datetime.now().isoformat(timespec="seconds"),
    "source": src.split("/")[-1],
    "mandors": mandors,
    "crews": crews,
    "employees": sorted(emp.values(), key=lambda e: e[1].lower()),
    "operations": ops, "paddocks": pad, "units": units, "implements": imps,
}
json.dump(master, open(out, "w"), ensure_ascii=False, separators=(",", ":"))
print({k: (len(v) if hasattr(v, "__len__") and not isinstance(v, str) else v) for k, v in master.items()})
