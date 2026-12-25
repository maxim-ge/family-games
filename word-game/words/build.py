# /// script
# dependencies = ["pymorphy3==2.0.6", "pymorphy3-dicts-ru==2.4.417150.4580142"]
# ///
"""Combines the sources, see README.md, into ru.txt and en.txt.

A line is a word, then + when people know it, or ! when it is a big word too.
Usage: uv run words/build.py <folder of the sources>
"""
import csv, re, sys
from collections import Counter
from pathlib import Path
import pymorphy3

SRC, HERE = Path(sys.argv[1]), Path(__file__).parent
lines = lambda p: [l.strip() for l in p.read_text(encoding="utf-8-sig").splitlines() if l.strip()]
norm = lambda w: w.strip().lower().replace("ё", "е")
RU, EN = re.compile("[а-я]{3,}"), re.compile("[a-z]{3,}")
clean = lambda words, abc: {n for w in words if abc.fullmatch(n := norm(w))}
bad = [norm(l) for l in lines(HERE / "unsuitable.txt") if l[0] != "#"]
suitable = lambda w: not any(w.startswith(b[:-1]) if b.endswith("*") else w == b for b in bad)
freq = lambda f, abc: {w: i for i, w in reversed(list(enumerate(norm(l.split()[0]) for l in lines(SRC / f)))) if abc.fullmatch(w)}

def derived(big, words):
    letters, have = set(big), Counter(big)
    return [w for w in words if len(w) < len(big) and letters.issuperset(w) and not Counter(w) - have]

def write(name, words, known, candidates, least):
    known = {w for w in known & words if suitable(w)}
    bigs = {b for b in candidates & known if len(derived(b, known)) >= least}
    (HERE / name).write_text("".join(w + ("!" if w in bigs else "+" if w in known else "") + "\n" for w in sorted(words)), encoding="utf-8")
    print(f"{name}: {len(words)} words, {len(known)} known, {len(bigs)} big")

# Russian: common nouns in the nominative singular, and those with no singular
harrix = clean(lines(SRC / "ru_nouns.txt"), RU)
with open(SRC / "or_nouns.csv", encoding="utf-8-sig") as f:
    openrussian = clean((r["bare"] for r in csv.DictReader(f, delimiter="\t") if r["bare"].islower()), RU)
names = {"Name", "Surn", "Patr", "Geox", "Orgn", "Trad", "Abbr", "Init", "Erro"}
morph = [(w, tag) for w, tag, *_ in pymorphy3.MorphAnalyzer().dictionary.iter_known_words() if tag.POS == "NOUN" and "nomn" in tag]
opencorpora = clean((w for w, tag in morph
    if not names & set(tag.grammemes) and ("sing" in tag or "Pltm" in tag)), RU)
extra = clean(lines(HERE / "extra-ru.txt"), RU)
# Also a name of a person or a place, e.g. "дина": accepted, but not offered
also_name = clean((w for w, tag in morph if {"Name", "Surn", "Patr", "Geox"} & set(tag.grammemes)), RU)
rank = freq("ru_50k.txt", RU)
ru = harrix | openrussian | opencorpora | extra
write("ru.txt", ru, {w for w in ru - also_name if w in rank and (w in openrussian or w in harrix)} | extra,
      {w for w in harrix & openrussian if 8 <= len(w) <= 13 and rank.get(w, 10**6) < 30000}, 25)

# English: any word, but names and abbreviations
esdb = {s: {w for w in lines(SRC / f"esdb{s}.txt") if EN.fullmatch(w)} for s in (35, 50, 60)}
junk = {w for w in esdb[60] if re.fullmatch("[ivxlcdm]+", w)} # Roman numbers; the words among them are in ENABLE
en = clean(lines(SRC / "enable1.txt"), EN) | esdb[60] - junk | clean(lines(HERE / "extra-en.txt"), EN)
rank = freq("en_50k.txt", EN)
write("en.txt", en, esdb[50], {w for w in esdb[35] if 8 <= len(w) <= 12 and rank.get(w, 10**6) < 15000}, 40)
