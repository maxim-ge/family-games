# /// script
# dependencies = ["pymorphy3==2.0.6", "pymorphy3-dicts-ru==2.4.417150.4580142"]
# ///
"""Combines the sources, see README.md, into ru.txt and en.txt.

Only singular common nouns pass, and nouns with no everyday singular, such as "scissors".
A line is a word, then + when it is a frequent one, or ! when it is a big word too.
With - it is the plural of a frequent word: refused, and the game says why.
Usage: uv run words/build.py <folder of the sources>
"""
import csv, re, sqlite3, sys
from collections import Counter
from pathlib import Path
import pymorphy3

SRC, HERE = Path(sys.argv[1]), Path(__file__).parent
lines = lambda p: [l.strip() for l in p.read_text(encoding="utf-8-sig").splitlines() if l.strip()]
norm = lambda w: w.strip().lower().replace("ё", "е")
RU, EN = re.compile("[а-я]{3,}"), re.compile("[a-z]{3,}")
clean = lambda words, abc: {n for w in words if abc.fullmatch(n := norm(w))}
# The files edited by hand, one for each language, e.g. keep-ru.txt
by_hand = lambda what, lang: {norm(w) for l in lines(HERE / f"{what}-{lang}.txt") if l[0] != "#" for w in l.split()}
freq = lambda f, abc: {w: i for i, w in reversed(list(enumerate(norm(l.split()[0]) for l in lines(SRC / f)))) if abc.fullmatch(w)}

def derived(big, words):
    letters, have = set(big), Counter(big)
    return [w for w in words if len(w) < len(big) and letters.issuperset(w) and not Counter(w) - have]

def write(lang, words, frequent, candidates, least, plurals):
    """plurals: a plural to its singulars"""
    bad = by_hand("unsuitable", lang)
    suitable = lambda w: not any(w.startswith(b[:-1]) if b.endswith("*") else w == b for b in bad)
    frequent = {w for w in frequent & words if suitable(w)}
    bigs = {b for b in candidates & frequent if len(derived(b, frequent)) >= least}
    refused = {p for p, ones in plurals.items() if p not in words and ones & frequent and suitable(p)}
    mark = lambda w: "!" if w in bigs else "+" if w in frequent else "-" if w in refused else ""
    (HERE / f"{lang}.txt").write_text("".join(w + mark(w) + "\n" for w in sorted(words | refused)), encoding="utf-8")
    print(f"{lang}.txt: {len(words)} words, {len(frequent)} frequent, {len(bigs)} big, {len(refused)} plurals refused")

# Russian: common nouns in the nominative singular, and those with no singular
harrix = clean(lines(SRC / "ru_nouns.txt"), RU)
with open(SRC / "or_nouns.csv", encoding="utf-8-sig") as f:
    rows = [r for r in csv.DictReader(f, delimiter="\t") if r["bare"].islower()]
openrussian = clean((r["bare"] for r in rows), RU)
names = {"Name", "Surn", "Patr", "Geox", "Orgn", "Trad", "Abbr", "Init", "Erro"}
morph = [(norm(w), tag, norm(one)) for w, tag, one, *_ in pymorphy3.MorphAnalyzer().dictionary.iter_known_words() if tag.POS == "NOUN" and "nomn" in tag]
opencorpora = clean((w for w, tag, _ in morph
    if not names & set(tag.grammemes) and ("sing" in tag or "Pltm" in tag)), RU)
extra, keep, refuse = (by_hand(what, "ru") for what in ("extra", "keep", "refuse"))
# Plurals: a word goes when it is the plural of another one, unless it is a singular too, e.g. "вина",
# or OpenRussian has it as plural only, e.g. "часы". OpenCorpora has too many of those, e.g. "коты"
plurals, singular, plural_only = {}, set(), set()
for r in rows:
    one, many = norm(r["bare"]), {norm(p.replace("'", "")) for p in r["pl_nom"].split(",")}
    if r["pl_only"] == "1": plural_only.add(one); continue
    if one not in many: singular.add(one)
    for p in many - {one}: plurals.setdefault(p, set()).add(one)
for w, tag, one in morph:
    if names & set(tag.grammemes): continue
    if "sing" in tag: singular.add(w)
    elif "Pltm" not in tag: plurals.setdefault(w, set()).add(one)
own = singular | (plural_only - refuse)
plurals = {p: ones for p, ones in plurals.items() if RU.fullmatch(p) and p not in own}
# Also a name of a person or a place, e.g. "роза": accepted, but not offered
also_name = clean((w for w, tag, _ in morph if {"Name", "Surn", "Patr", "Geox"} & set(tag.grammemes)), RU)
rank = freq("ru_50k.txt", RU)
ru = (harrix | openrussian | opencorpora) - plurals.keys() - refuse | extra | keep
write("ru", ru, {w for w in ru - also_name if w in rank and (w in openrussian or w in harrix)} | extra | keep,
      {w for w in harrix & openrussian if 8 <= len(w) <= 13 and rank.get(w, 10**6) < 30000}, 25, plurals)

# English: ESDB tells the nouns, "n0", or "m0" when a verb too, and the plurals, "ns" or "ms"; it knows nearly all of ENABLE
esdb = {s: {w for w in lines(SRC / f"esdb{s}.txt") if EN.fullmatch(w)} for s in (35, 50, 60)}
junk = {w for w in esdb[60] if re.fullmatch("[ivxlcdm]+", w)} # Roman numbers; the words among them are in ENABLE
nouns, plurals = set(), {}
extra, keep, refuse = (by_hand(what, "en") for what in ("extra", "keep", "refuse"))
for w, one, pos in sqlite3.connect(f"file:{SRC / 'scowl.db'}?mode=ro", uri=True).execute(
        "select word, lemma, pos from entries where pos in ('n0', 'm0', 'ns', 'ms')"):
    if not EN.fullmatch(w): continue
    if pos in ("n0", "m0"): nouns.add(w)
    elif w != one: plurals.setdefault(w, set()).add(one)
en = (clean(lines(SRC / "enable1.txt"), EN) | esdb[60] - junk) & nouns - refuse | extra | keep
rank = freq("en_50k.txt", EN)
write("en", en, esdb[50] | keep, {w for w in esdb[35] if 8 <= len(w) <= 12 and rank.get(w, 10**6) < 15000}, 40, plurals)
