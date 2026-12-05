# Note2Quiz

Turn a page of lecture notes into a study set: a 3-line summary, a keyword map, flashcards, five multiple-choice questions and three fill-in-the-blank questions — all in one static HTML page.

Paste notes, click **Generate quiz**, answer, and get a score with a review of what you missed.

Everything runs in the browser. There is no backend, no account, no upload, and no network request. The page works by double-clicking `index.html`.

Built for **SLAY HACKS 2026** (Devpost), deadline 7 December 2026.

---

## Run it locally

1. Download or clone this folder.
2. Double-click `index.html` (or open it from your browser's File → Open menu).

That's it — no build step, no `npm install`, no server. `index.html` loads `styles.css` and `app.js` with relative paths, so the folder can be moved anywhere, including a USB stick, and still work offline.

If you prefer a local server:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

The app also works from `file://`. Copy and print fall back to browser-native features when the Clipboard API is unavailable.

## What you get

| Section | What it does |
| --- | --- |
| **Summary** | Exactly three extractive lines picked from your notes, in the order they appear. |
| **Keywords** | Up to 12 terms ranked by TF-IDF, each with a mention count. Click a term to see the sentence(s) it came from, with the term highlighted. |
| **Flashcards** | Five term → source-sentence cards. Click to flip (3D flip, keyboard accessible). |
| **Multiple choice** | Five questions with one correct answer and three distractors drawn from other keywords in the same notes. Feedback is instant: the right answer turns green, a wrong pick turns red. |
| **Fill in the blank** | Three cloze questions with a length hint. Answers are checked case-insensitively and ignore extra spaces and punctuation. |
| **Score** | One point per question (8 total), a review of every miss with the correct answer and its source sentence, and **Practice again**, which reshuffles question and option order. |
| **Extras** | Copy results as plain text, print a clean worksheet, and automatic saving of your last notes to `localStorage` so a refresh keeps them. |

The interface is English, but the generator accepts Chinese notes, English notes, or a mix of both in the same textarea.

## How it works

No libraries, no model weights — roughly 1,500 lines of plain JavaScript doing classical NLP on the device.

### 1. Sentence splitting

Text is split on paragraph and bullet boundaries, then scanned character by character for `。！？!?；;…` and `.`. The scanner avoids splitting on decimals (`3.14`), common abbreviations (`e.g.`, `Fig.`) and initials, and keeps closing quotes with their sentence. Short unterminated fragments such as headings are dropped.

### 2. Tokenisation

**English:** lowercase, strip punctuation, light suffix stemming (`membranes` → `membrane`, `processes` → `process`), filter a 269-word stopword list, and keep uppercase acronyms intact (`ATP`, `NADPH`). Adjacent word pairs that repeat become phrase terms, which is how `carbon dioxide`, `Calvin cycle` and `light reactions` survive as single keywords.

**Chinese:** no segmenter and no dictionary. Each run of CJK characters produces every 2–4 character n-gram, which is then pruned:

- n-grams containing a function character (的, 了, 是, 在, 和, 为, …) are dropped;
- n-grams that swallow a stopword (能够, 过程, 使用, …) are dropped;
- a short n-gram that almost always appears inside a longer term is treated as a fragment of that term (反应 inside 光反应 / 暗反应);
- n-grams that start or end in the middle of another word are dropped (成葡萄糖, 利用光);
- four-character n-grams seen only once must be corroborated by their two halves.

That is why 光合作用, 叶绿体, 光反应, 暗反应, 二氧化碳 and 气孔 come out as clean keywords from a Chinese biology note.

### 3. TF-IDF keyword ranking

Each sentence is a document. A term's weight is `tf × idf`, where `idf = log(1 + N / (1 + df))`, aggregated across the sentences it appears in, with small boosts for longer Chinese terms and for multi-word phrases. Candidates are ranked, then overlapping terms are removed so `光合作用` suppresses `作用`, and `carbon dioxide` suppresses `carbon`.

### 4. Extractive summary

Sentences are scored by the summed IDF of their distinct terms divided by length, with a bonus for early position and for sentences that look like definitions. The top three are chosen with a diversity check (near-duplicate sentences are skipped), then re-sorted into their original order so the summary still reads top to bottom.

### 5. Question generation

- **Flashcards** use a term and the sentence where it is most prominent, with the term highlighted on the back.
- **Multiple choice** first looks for a definition pattern — `X is a …`, `X, an …`, `… called X`, `X是指…`, `X称为…`. If found, the question asks which term matches that description. Otherwise a sentence containing exactly one occurrence of the term is shown with the term masked. The three distractors are other keywords from the same notes, in the same script (Chinese options for Chinese answers, Latin for Latin), with substring overlap filtered out.
- **Cloze** uses only sentences where the term appears exactly once, so the blank cannot be solved from a second mention, and shows the answer length as a hint.

### 6. Scoring

Multiple choice and cloze are worth one point each — eight in total. Cloze answers are normalised (case, spacing, punctuation) and a singular/plural variant is accepted. Unanswered questions count as wrong and are listed in the review.

### Short notes

If the notes cannot fill a full 5 + 5 + 3 set, the app says so in a notice above the results and generates as many questions as it can. With fewer than four usable keywords, multiple-choice questions are skipped rather than invented; with no full sentences at all, the app explains what it needs instead of rendering an empty quiz.

## About the "AI"

This is deliberately honest: **there is no AI model and no API call.** The app uses statistical and rule-based natural language processing — TF-IDF, n-gram extraction, stopword lists, pattern matching — running locally in JavaScript.

- No server, no database, no API key.
- No network requests at all: fonts, icons and styles are local or inline.
- Your notes are never uploaded. They are saved only in this browser's `localStorage`, under the key `note2quiz.notes.v1`, so a refresh does not lose them.

An optional Gemini (or similar) abstractive-summary toggle was considered and deliberately **left out**: it would require a paid API key and would send notes off the device, which contradicts the privacy promise on the page.

The trade-off is real: an extractive summary copies sentences rather than rewriting them, and keyword extraction can occasionally surface a generic word. That is documented under limitations below rather than hidden.

## Limitations

- **Extractive, not abstractive.** Summary lines are sentences from your notes, not new prose.
- **Rule-based keywords.** TF-IDF with n-grams favours frequent content words; very short notes can produce generic terms. Chinese segmentation is a heuristic, so an occasional odd fragment can reach the keyword chips.
- **Naive English stemming.** Irregular plurals (`leaf` / `leaves`) are not merged.
- **Notes need sentences.** Bullet fragments without punctuation are merged with the following line; a list of bare terms will produce few questions.
- **No persistence of results.** Only the notes are saved, not your answers.

## Files

```
index.html        page structure
styles.css        light theme, responsive down to ~360px, print styles
app.js            all logic: tokenisation, TF-IDF, summary, questions, UI
sample-notes.txt  ~300-word English photosynthesis lecture sample
README.md         this file
```

`sample-notes.txt` is also embedded in `app.js`, because `fetch()` of a local file is blocked on `file://` in most browsers — the **Use sample notes** button therefore works with no server.

## Browser support

Chrome, Edge, Firefox and Safari (current versions). Uses standard ES2017+ features and CSS Grid; no polyfills, no build tools.

## SLAY HACKS 2026

This is the first trial project for **SLAY HACKS 2026**, submitted via Devpost. The brief: a one-page static site using only HTML, CSS and vanilla JavaScript, no login, no backend, no database, no paid API keys, and notes that never leave the browser. Note2Quiz meets all of those constraints, and the privacy line at the top of the page is the product promise, not decoration.

## Fixes

- **2026-12-04 — Chinese keyword fragments fixed.** Chinese term extraction
  used to emit fragments such as “卡尔文循” / “尔文循环” (pieces of the
  5-character word 卡尔文循环) as keywords and fill-in answers. Cause: terms
  were capped at 4 characters, and the superstring check only looked at
  terms that survived scoring. Fix: terms now go up to 6 characters, and a
  term is dropped when raw n-gram counts show it never occurs outside one
  longer plausible word. Verified in Node with Chinese photosynthesis notes
  (see `~/workspace/goals/12-7-8/hidden_files/note2quiz-cn-repro/`):
  “卡尔文循环” is now the keyword and cloze answer, no fragments remain,
  and the English sample output is unchanged.

## License

MIT — use it, fork it, teach with it.
