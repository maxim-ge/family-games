"""Makes wiktionary-<language>.tsv, a small extract of the nouns of Wiktionary, by kaikki.org, whose files are too big to keep, and change.

An entry on a line: the word, the marks of its senses, its plurals, and the words it is a form of.
Usage: python3 words/extract.py <folder of the sources> es nl
"""
import json, re, sys
from pathlib import Path

SRC, HERE = Path(sys.argv[1]), Path(__file__).parent
MARKS = {"form-of", "alt-of", "alternative", "plural", "plural-only", "diminutive", "augmentative", "abbreviation", "initialism",
         "acronym", "misspelling", "pronunciation-spelling", "obsolete", "archaic", "rare", "vulgar", "offensive", "slur", "no-gloss"}
for lang in sys.argv[2:]:
    out = set()
    for line in open(SRC / f"{lang}_nouns.jsonl", encoding="utf-8"):
        d = json.loads(line)
        if not re.fullmatch(r"[^\W\d_]{2,}", d["word"]): continue # one word, of letters only
        senses = dict.fromkeys(",".join(sorted(MARKS & set(s.get("tags", [])))) or "-" for s in d["senses"])
        plurals = dict.fromkeys(f["form"] for f in d.get("forms", []) if set(f.get("tags", [])) == {"plural"})
        bases = dict.fromkeys(f["word"] for s in d["senses"] for f in s.get("form_of", []))
        out.add("\t".join([d["word"], "|".join(senses), "|".join(plurals), "|".join(bases)]))
    (HERE / f"wiktionary-{lang}.tsv").write_text("".join(l + "\n" for l in sorted(out)), encoding="utf-8")
    print(f"{lang}: {len(out)} entries")
