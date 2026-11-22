"""Generate the requested copy-only review, comparing saved source to current preview."""
from html.parser import HTMLParser
from html import escape, unescape
from pathlib import Path
import subprocess
import json
import re
import difflib

OUT = Path("generated-artifacts")
OUT.mkdir(exist_ok=True)
PAGES = {
    "index.html": "/",
    "shop.html": "/shop",
    "product.html": "/product?sku=…",
    "creators.html": "/creators",
    "thanks.html": "/thanks",
    "black-friday.html": "/black-friday (all states)",
}
BLOCKS = set("title p h1 h2 h3 h4 h5 h6 li summary button a label small span strong b em th td".split())
VOID = set("area base br col embed hr img input link meta param source track wbr".split())


def baseline(file):
    return subprocess.check_output(["git", "show", f"HEAD:{file}"], text=True)


def clean(value):
    return re.sub(r"\s+", " ", unescape(value)).strip()


class Copy(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=True)
        self.stack = [{"path": "", "children": {}, "active": None, "context": []}]
        self.values = {}
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        parent = self.stack[-1]
        counts = parent["children"]
        counts[tag] = counts.get(tag, 0) + 1
        identity = (
            "#" + attrs["id"] if attrs.get("id") else
            "[sku=" + attrs["data-sku"] + "]" if attrs.get("data-sku") else
            "." + attrs["class"].split()[0] if attrs.get("class") else
            ":" + str(counts[tag])
        )
        key = parent["path"] + "/" + tag + identity + ":" + str(counts[tag])
        semantic = tag + identity
        context = parent["context"] + [semantic]
        for attr in ("alt", "aria-label", "placeholder", "title"):
            if attr in attrs and attrs[attr].strip():
                self.values[key + "/@" + attr] = (f"{semantic} — {attr}", clean(attrs[attr]))
        if tag == "meta" and attrs.get("content"):
            name = attrs.get("name") or attrs.get("property") or attrs.get("http-equiv") or key
            self.values["meta:" + name] = ("Metadata: " + name, clean(attrs["content"]))
        if tag in VOID:
            return
        active = None
        if tag in BLOCKS and not any(frame["active"] for frame in self.stack):
            active = {"text": [], "key": key, "label": " › ".join(context[-4:])}
        self.stack.append({"path": key, "children": {}, "active": active, "context": context, "tag": tag})

    def handle_endtag(self, tag):
        index = next((i for i in range(len(self.stack) - 1, 0, -1) if self.stack[i].get("tag") == tag), None)
        if index is None:
            return
        while len(self.stack) > index:
            frame = self.stack.pop()
            active = frame["active"]
            if active:
                text = clean(" ".join(active["text"]))
                if text:
                    self.values[active["key"]] = (active["label"], text)

    def handle_data(self, data):
        if any(frame.get("tag") in ("script", "style") for frame in self.stack):
            return
        for frame in self.stack:
            if frame["active"]:
                frame["active"]["text"].append(data)
                return


def differences(before, after, prefix=""):
    if isinstance(before, dict) and isinstance(after, dict):
        for key in dict.fromkeys([*before, *after]):
            yield from differences(before.get(key), after.get(key), prefix + "." + str(key) if prefix else str(key))
    elif isinstance(before, list) and isinstance(after, list):
        for index in range(max(len(before), len(after))):
            yield from differences(before[index] if index < len(before) else None,
                                   after[index] if index < len(after) else None, prefix + f"[{index}]")
    elif before != after and (isinstance(before, str) or isinstance(after, str)):
        yield prefix, before, after


rows = []


def add(page, place, before, after):
    if before != after:
        rows.append({"page": page, "place": place, "before": before or "— Not present —", "after": after or "— Removed —"})


for file, page in PAGES.items():
    old = Copy(baseline(file)).values
    new = Copy(Path(file).read_text()).values
    for key in dict.fromkeys([*old, *new]):
        before = old.get(key)
        after = new.get(key)
        if (before[1] if before else None) != (after[1] if after else None):
            add(page, (after or before)[0], before[1] if before else None, after[1] if after else None)
    # Compare served, fully generated structured data, not the empty source FAQ slot.
    ld_pattern = r'<script\b(?=[^>]*\btype="application/ld\+json")[^>]*>([\s\S]*?)</script>'
    old_ld = [json.loads(block) for block in re.findall(ld_pattern, baseline(file)) if block.strip()]
    new_ld = [json.loads(block) for block in re.findall(ld_pattern, Path("dist", file).read_text()) if block.strip()]
    for field, before, after in differences(old_ld, new_ld):
        add(page, "Search structured data: " + field, before, after)

node_code = r"""
import fs from 'node:fs';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
const before = execFileSync('git', ['show','HEAD:js/main.js'], {encoding:'utf8'});
const after = fs.readFileSync('js/main.js','utf8');
const names = {P:'{', TIMING:'{', PFAQ:'{', OTHER:'[', QUESTIONS:'[', ROLE:'{', QWHEN:'{'};
function read(source) {
  const data={};
  for(const [name,open] of Object.entries(names)){
    const close=open==='{'?'}':']';
    const match=source.match(new RegExp('var '+name+' = (\\'+open+'[\\s\\S]*?\\n  \\'+close+');'));
    const inline=source.match(new RegExp('var '+name+' = (\\'+open+'[^\\n]+\\'+close+');'));
    if(!match&&!inline)throw new Error('Missing '+name);
    // Prefer the single-line object where applicable; a multiline search can otherwise overcapture.
    data[name]=vm.runInNewContext('('+(inline||match)[1]+')');
  }
  const fragment=source.match(/html \+= ('<section class="psec psec--dark"[\s\S]*?');/);
  data.whyStrip=vm.runInNewContext(fragment[1]);
  return data;
}
console.log(JSON.stringify({before:read(before),after:read(after)}));
"""
data = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", node_code], text=True))
for name in ("P", "TIMING", "PFAQ", "OTHER", "QUESTIONS", "ROLE", "QWHEN"):
    for field, before, after in differences(data["before"][name], data["after"][name]):
        if name == "P":
            sku = field.split(".")[0]
            page = f"/product?sku={sku} — shared catalog"
            if any(field.startswith(sku + "." + key) for key in ("eyebrow", "tag")):
                page += "; /shop and related-product cards"
            if ".ingredients[" in field or any(field.startswith(sku + "." + key) for key in ("benefits", "inside", "desc", "pills")):
                page += "; included-formula sections on bundle pages where applicable"
        elif name in ("QUESTIONS", "ROLE", "QWHEN"):
            page = "Quiz overlay on public pages"
            if name == "QWHEN":
                page += "; homepage quiz preview uses its own separately listed copy"
        elif name in ("TIMING", "PFAQ"):
            sku = field.split(".")[0]
            page = f"/product?sku={sku}; bundle pages including that formula"
        else:
            page = "Product pages — supporting-ingredient explanations"
        add(page, f"Shared {name}: {field}", before, after)

old = Copy(data["before"]["whyStrip"]).values
new = Copy(data["after"]["whyStrip"]).values
for key in dict.fromkeys([*old, *new]):
    before, after = old.get(key), new.get(key)
    add("All /product?sku=… pages", "Why a strip: " + (after or before)[0],
        before[1] if before else None, after[1] if after else None)
add("All /product?sku=… pages", "Formula comparison, caffeine row for non-Sports formulas", "None", "No added caffeine")
add("/ — all four homepage ingredient lists", "Keyboard/accessibility label", None,
    "Active ingredients and amounts; scroll to see the complete list")

old_lines = baseline("llms.txt").splitlines()
new_lines = Path("llms.txt").read_text().splitlines()
for kind, i, j, a, b in difflib.SequenceMatcher(None, old_lines, new_lines).get_opcodes():
    if kind != "equal":
        add("/llms.txt — public plain-text product facts", "Fact entry", "\n".join(old_lines[i:j]), "\n".join(new_lines[a:b]))

assert rows, "No changes found"
Path(OUT, "text-changes-review.json").write_text(json.dumps(rows, indent=2, ensure_ascii=False))

groups = {}
for row in rows:
    groups.setdefault(row["page"], []).append(row)
parts = []
number = 0
for page, entries in groups.items():
    body = []
    for row in entries:
        number += 1
        body.append(f'<tr><td><b>{number}</b><small>{escape(row["place"])}</small></td>'
                    f'<td>{escape(row["before"])}</td><td>{escape(row["after"])}</td></tr>')
    parts.append(f'<section><h2>{escape(page)}</h2><table><thead><tr><th>Location</th><th>Before</th><th>After</th></tr></thead>'
                 f'<tbody>{"".join(body)}</tbody></table></section>')

html = f"""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>DOCO — Complete before/after copy review</title>
<style>
body{{font:16px/1.55 system-ui,sans-serif;color:#172033;background:#f6f7f9;margin:0}}main{{max-width:1400px;margin:auto;padding:32px 20px}}
h1{{font-size:32px}}h2{{font-size:20px;margin-top:38px;overflow-wrap:anywhere}}.note{{background:white;border-left:4px solid #ef8120;padding:18px}}
table{{width:100%;border-collapse:collapse;table-layout:fixed;background:white}}th,td{{text-align:left;vertical-align:top;border:1px solid #d7dce4;padding:14px;overflow-wrap:anywhere;white-space:pre-wrap}}th{{background:#142442;color:white}}th:first-child{{width:24%}}
small{{display:block;color:#576176;margin-top:5px}}input{{font:inherit;padding:12px;width:min(650px,90%);border:1px solid #9ca7b6;border-radius:5px}}
@media(max-width:650px){{main{{padding:18px 10px}}th,td{{padding:8px;font-size:12px}}th:first-child{{width:22%}}}}
@media print{{body{{background:white}}input,label{{display:none}}tr{{break-inside:avoid}}h2{{break-after:avoid}}}}
</style><main><h1>DOCO: complete before/after text review</h1>
<div class="note"><p><b>{len(rows)} change entries.</b> This lists the net text changes from the saved source before the current accuracy/copy-edit round to the current preview. Intermediate wording is not shown. This is not a comparison against the published live site.</p>
<p>Includes visible copy, accessible labels, metadata, generated search FAQs, shared product/quiz text and public plain-text facts. Shared wording is listed once with the pages that use it; repeated static desktop/mobile buttons are listed separately.</p>
<p><b>FDA footer disclaimer retained unchanged.</b> No publishing was performed. Prices, formula amounts, Stripe checkout, Black Friday offers and scheduling were not changed by this copy review.</p>
<p>Non-text fixes from this round: complete ingredient lists can be scrolled/focused on phones; comparison bars use equal decorative lengths. Test-only wording and internal documentation are not customer-facing copy and are excluded.</p></div>
<p><label for="filter">Filter by page or wording</label><br><input id="filter" type="search" placeholder="Example: /creators, Passionflower, caffeine"></p>
{"".join(parts)}
<script>
document.getElementById('filter').addEventListener('input', function() {{
 const q=this.value.toLowerCase();
 document.querySelectorAll('section').forEach(s=>{{let shown=0;const title=s.querySelector('h2').textContent.toLowerCase();s.querySelectorAll('tbody tr').forEach(r=>{{r.hidden=!(title+' '+r.textContent.toLowerCase()).includes(q);if(!r.hidden)shown++;}});s.hidden=!shown;}});
}});
</script></main></html>"""
Path(OUT, "text-changes-review.html").write_text(html)
print(f"Created complete copy report: {len(rows)} entries across {len(groups)} page/scope groups")
