/* Note2Quiz — all logic. Vanilla JS, no libraries, no network. */
(function (global) {
  'use strict';

  /* ====================================================================
     1. Word lists
     ==================================================================== */

  const EN_STOPWORDS = new Set(`
a about above across after again against all almost along already also although always am among an and another any
are around as at be because been before being below between both but by can cannot could did do does doing done
down during each either else enough even ever every few for from further get gets got had has have having he her
here hers herself him himself his how however i if in into is it its itself just least less like made make makes
many may me might more most much must my myself need needs no nor not now of off on once one only or other others
our ours out over own per perhaps quite rather really said same say says see seem seems she should since so some
such than that the their theirs them themselves then there these they this those though through thus to too under
until up upon us very was we well were what when where whether which while who whom whose why will with within
without would you your yours yourself also etc vs fig figure chapter lecture note notes example examples using
used use thing things way ways type types number amount
green blue red yellow small large big little high low long short fast slow good bad main whole entire certain
various possible available useful able different same new old first last next
called call calls take takes took place happen happens occur occurs include includes contain contains show shows
become becomes remain remains allow allows cause causes lead leads produce produces give gives known known
`.trim().split(/\s+/));

  // Multi-character Chinese function words and filler nouns.
  const CN_STOPWORDS = new Set(`
一个 一种 一些 一样 一起 一直 一定 一般 一切 这个 那个 这些 那些 这样 那样 这种 那种 这时 那时 我们 你们
他们 她们 它们 自己 什么 怎么 怎样 为什么 因为 所以 因此 如果 虽然 但是 然后 并且 而且 就是 不是 没有
可以 能够 已经 还是 只是 由于 对于 关于 通过 根据 表示 进行 具有 主要 重要 非常 很多 许多 每个 各种
不同 相同 同时 之后 之前 其中 此外 例如 比如 以及 以上 以下 方面 过程 时候 东西 情况 问题 方法 方式
部分 之间 用来 使得 及其 包括 属于 产生 使用 利用 需要 应该 可能 通常 往往 不仅 而是 这是 那是 中有 阶段 速率
中也 都在 有所 不断 逐渐 分别 各自 其它 其他 为此 从而 一样 不能 不会 只有 还要 还是 于是 另外 同时
上面 下面 里面 外面 当中 整个 全部 所有 分别
`.trim().split(/\s+/));

  // Single characters that never belong inside a content term.
  const CN_STOP_CHARS = new Set(
    '的了着是在和与及或而其这那个些为以被把让使对从到于由因所也都就得很更最又再才只但却并且则若如之此该每各等呢吗吧啊地得过将已未中外时后前上下里'
      .split('')
  );

  // Characters that rarely start a technical noun (mostly verbs and particles).
  const CN_BAD_PREFIX = new Set(
    '成用出入到会能要可正给至做搞使得让把被从向于为以及或和与在都也就还又再只更最很不没未已将对于由因所则如若之此该每各等并且但却而这是个些着了过地'
      .split('')
  );

  const SENT_END = new Set(['。', '！', '？', '!', '?', '；', ';', '.', '…', '！', '？']);

  /* ====================================================================
     2. Text utilities
     ==================================================================== */

  const CJK_RE = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;
  const CJK_RUN_RE = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]+/g;

  const ABBREV = /(?:e\.g|i\.e|etc|vs|dr|mr|mrs|ms|prof|fig|no|al|approx|cf|sec|ch)\.$/i;

  function splitSentences(input) {
    const text = String(input || '').replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ');
    const out = [];
    const paragraphs = text.split(/\n{2,}/);

    for (const para of paragraphs) {
      // Break bullet lists and numbered lists into their own chunks.
      const lines = para.split('\n');
      const chunks = [];
      let buf = '';
      for (const line of lines) {
        const isBullet = /^\s*(?:[-*•·–—]|\d+[.)]|[a-z][.)])\s+/i.test(line);
        if (isBullet && buf.trim()) {
          chunks.push(buf);
          buf = '';
        }
        buf += (buf ? ' ' : '') + line.replace(/^\s*(?:[-*•·–—]|\d+[.)])\s+/, '');
      }
      if (buf.trim()) chunks.push(buf);

      for (const chunk of chunks) {
        let cur = '';
        for (let i = 0; i < chunk.length; i++) {
          const ch = chunk[i];
          cur += ch;
          if (!SENT_END.has(ch)) continue;

          if (ch === '.') {
            const prev = chunk[i - 1] || '';
            const next = chunk[i + 1] || '';
            if (/\d/.test(prev) && /\d/.test(next)) continue;      // 3.14
            if (next && !/[\s"'”’」』）)\]]/.test(next)) continue;  // mid-word / url
            if (ABBREV.test(cur)) continue;
            if (/\b[A-Z]\.$/.test(cur)) continue;                   // initials
          }
          // absorb trailing quotes and brackets that belong to the sentence
          while (i + 1 < chunk.length && /["'”’」』）)\]]/.test(chunk[i + 1])) {
            i++;
            cur += chunk[i];
          }
          const s = cur.trim();
          if (s) out.push(s);
          cur = '';
        }
        if (cur.trim()) out.push(cur.trim());
      }
    }
    return out;
  }

  function isContentful(sentence) {
    const cjk = (sentence.match(/[\u3400-\u4dbf\u4e00-\u9fff]/g) || []).length;
    const latin = (sentence.match(/[A-Za-z]+/g) || []).length;
    if (cjk + latin < 3) return false;
    const terminated = /[。！？!?；;…]["'”’」』）)\]]?$/.test(sentence);
    if (!terminated && sentence.length < 32) return false;   // headings, labels
    if (cjk === 0 && latin < 4) return false;
    return true;
  }

  function countWords(text) {
    const latin = (text.match(/[A-Za-z][A-Za-z'’\-]*/g) || []).length;
    const cjk = (text.match(/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g) || []).length;
    return latin + cjk;
  }

  function stem(word) {
    if (word.length <= 4) return word;
    if (/ies$/.test(word)) return word.slice(0, -3) + 'y';
    if (/(?:ses|xes|zes|ches|shes)$/.test(word)) return word.slice(0, -2);
    if (/s$/.test(word) && !/(?:ss|us|is)$/.test(word)) return word.slice(0, -1);
    if (/ing$/.test(word) && word.length > 6) return word.slice(0, -3);
    if (/ed$/.test(word) && word.length > 5) return word.slice(0, -2);
    return word;
  }

  function bestSurface(t) {
    let best = '';
    let bestCount = -1;
    for (const [surface, count] of t.surfaces) {
      if (count > bestCount ||
         (count === bestCount && surface === surface.toLowerCase() && best !== best.toLowerCase())) {
        best = surface;
        bestCount = count;
      }
    }
    return best;
  }

  /* ====================================================================
     3. Model: sentences -> bag of terms -> tf-idf weights
     ==================================================================== */

  function addToBag(bag, key, surface, type) {
    let entry = bag.get(key);
    if (!entry) {
      entry = { count: 0, type, surfaces: new Map() };
      bag.set(key, entry);
    }
    entry.count++;
    entry.surfaces.set(surface, (entry.surfaces.get(surface) || 0) + 1);
  }

  function buildModel(sentences) {
    const terms = new Map();
    const docs = [];
    const cjkBigrams = new Map();
    // Raw counts of every CJK n-gram (2..6 chars), unfiltered: evidence for
    // the fragment check in pickTerms. A fragment's longer word may itself
    // have been dropped from the scored pool, so pool-only superstring
    // checks cannot see it.
    const cjkGramCounts = new Map();

    sentences.forEach((text, di) => {
      const bag = new Map();
      const seq = [];
      let tokens = 0;

      const latinTokens = [];
      const latinRe = /[A-Za-z][A-Za-z'’\-]*/g;
      let lm;
      while ((lm = latinRe.exec(text)) !== null) {
        latinTokens.push({ raw: lm[0], start: lm.index, end: lm.index + lm[0].length });
      }

      latinTokens.forEach((tok, idx) => {
        const surface = tok.raw.replace(/^[-'’]+|[-'’]+$/g, '');
        if (!surface) return;
        const isAcronym = surface.length >= 2 && surface.length <= 6 &&
                          surface === surface.toUpperCase() && /^[A-Z][A-Z0-9]*$/.test(surface);
        const lower = surface.toLowerCase();
        const key = isAcronym ? lower : stem(lower);

        if (!isAcronym) {
          if (key.length < 3) return;
          if (EN_STOPWORDS.has(key) || EN_STOPWORDS.has(lower)) return;
        }
        tokens++;
        addToBag(bag, key, surface, isAcronym ? 'acronym' : 'en');
        seq.push({ key, display: surface, idx, start: tok.start, end: tok.end, type: 'en' });
      });

      const runs = text.match(CJK_RUN_RE) || [];
      for (const run of runs) {
        const chars = Array.from(run);
        tokens += chars.length;
        for (let n = 2; n <= 6; n++) {
          for (let i = 0; i + n <= chars.length; i++) {
            const gram = chars.slice(i, i + n).join('');
            cjkGramCounts.set(gram, (cjkGramCounts.get(gram) || 0) + 1);
          }
        }
        for (let n = 2; n <= 6; n++) {
          for (let i = 0; i + n <= chars.length; i++) {
            const gram = chars.slice(i, i + n).join('');
            if (n < 3) {
              cjkBigrams.set(gram, (cjkBigrams.get(gram) || 0) + 1);
            }
            let stop = false;
            for (const c of gram) {
              if (CN_STOP_CHARS.has(c)) { stop = true; break; }
            }
            if (stop) continue;
            if (CN_STOPWORDS.has(gram)) continue;
            addToBag(bag, gram, gram, 'cn');
          }
        }
      }

      docs.push({ text, bag, seq, tokens: Math.max(tokens, 1), index: di });
    });

    // Aggregate document statistics.
    docs.forEach((doc, di) => {
      for (const [key, entry] of doc.bag) {
        let t = terms.get(key);
        if (!t) {
          t = { key, type: entry.type, df: 0, total: 0, docs: new Map(), surfaces: new Map() };
          terms.set(key, t);
        }
        t.df++;
        t.total += entry.count;
        t.docs.set(di, entry.count);
        for (const [surface, count] of entry.surfaces) {
          t.surfaces.set(surface, (t.surfaces.get(surface) || 0) + count);
        }
      }
    });

    // Two-word English phrases that repeat (e.g. "carbon dioxide").
    const pairs = new Map();
    docs.forEach((doc, di) => {
      for (let i = 0; i < doc.seq.length - 1; i++) {
        const a = doc.seq[i];
        const b = doc.seq[i + 1];
        if (!/^\s+$/.test(doc.text.slice(a.end, b.start))) continue;  // must be adjacent words
        if (a.key === b.key) continue;
        if (a.key.length < 3 || b.key.length < 3) continue;
        const key = a.key + ' ' + b.key;
        let p = pairs.get(key);
        if (!p) {
          p = { key, type: 'phrase', df: 0, total: 0, docs: new Map(), surfaces: new Map() };
          pairs.set(key, p);
        }
        p.total++;
        p.docs.set(di, (p.docs.get(di) || 0) + 1);
        const surface = a.display + ' ' + b.display;
        p.surfaces.set(surface, (p.surfaces.get(surface) || 0) + 1);
      }
    });

    for (const p of pairs.values()) {
      if (p.total < 2) continue;
      if (terms.has(p.key)) continue;
      p.df = p.docs.size;
      // Do not add a phrase whose parts were not kept as terms.
      terms.set(p.key, p);
    }

    // Drop low-confidence 4-character Chinese n-grams seen only once.
    for (const [key, t] of [...terms]) {
      if (t.type === 'cn' && t.total === 1 && key.length === 4) {
        const left = cjkBigrams.get(key.slice(0, 2)) || 0;
        const right = cjkBigrams.get(key.slice(2)) || 0;
        if (!(left === 1 && right === 1)) terms.delete(key);
      }
    }

    return { terms, docs, cjkGramCounts };
  }

  function termScore(t, n) {
    const idf = Math.log(1 + n / (1 + t.df));
    const lenBoost = t.type === 'cn' ? 1 + 0.07 * (t.key.length - 2) : 1;
    const phraseBoost = t.type === 'phrase' ? 1.18 : 1;
    return Math.pow(t.total, 0.82) * Math.pow(idf, 0.65) * lenBoost * phraseBoost;
  }

  // A long Chinese n-gram that swallows a function word is almost always noise.
  function hasStopSubstring(key) {
    for (let size = 2; size < key.length; size++) {
      for (let i = 0; i + size <= key.length; i++) {
        if (CN_STOPWORDS.has(key.slice(i, i + size))) return true;
      }
    }
    return false;
  }

  function rankTerms(terms, n) {
    const list = [];
    for (const t of terms.values()) {
      if (t.type === 'cn') {
        if (t.key.length >= 3 && CN_BAD_PREFIX.has(t.key[0])) continue;
        if (t.key.length >= 3 && hasStopSubstring(t.key)) continue;
      }
      const display = bestSurface(t);
      if (!display) continue;
      t.display = display;
      t.score = termScore(t, n);
      if (!isFinite(t.score) || t.score <= 0) continue;
      list.push(t);
    }
    return list;
  }

  // A longer n-gram counts as a real word (and therefore as evidence that
  // a shorter n-gram inside it is a fragment) when it holds no function
  // character, no stopword, and does not start with a verb/particle.
  function isPlausibleWord(gram) {
    if (CN_STOPWORDS.has(gram)) return false;
    if (CN_BAD_PREFIX.has(gram[0])) return false;
    for (const c of gram) {
      if (CN_STOP_CHARS.has(c)) return false;
    }
    if (hasStopSubstring(gram)) return false;
    return true;
  }

  function pickTerms(list, limit, sortKey, sentences, gramCounts) {
    const weight = (t) => t[sortKey] || t.score;
    const sorted = [...list].sort((a, b) => (weight(b) - weight(a)) || (b.display.length - a.display.length));
    const pool = sorted.slice(0, 400);

    // A short n-gram that is almost always part of a longer term is not its own word.
    const drop = new Set();
    for (const t of pool) {
      if (t.type !== 'cn' || t.key.length >= 4) continue;
      for (const other of pool) {
        if (other === t || other.type !== 'cn') continue;
        if (other.key.length !== t.key.length + 1) continue;
        if (other.total < t.total * 0.45) continue;
        if (other.key.indexOf(t.key) === -1) continue;
        drop.add(t.key);
        break;
      }
    }

    // An n-gram that usually sits inside another word is a fragment, not a term.
    if (sentences) {
      const known = new Set(pool.map((t) => t.key));
      pool.slice(0, 80).forEach((t) => {
        if (t.type !== 'cn' || t.key.length < 3) return;
        const first = t.key[0];
        const last = t.key[t.key.length - 1];
        for (const sentence of sentences) {
          let pos = sentence.indexOf(t.key);
          while (pos !== -1) {
            const prev = pos > 0 ? sentence[pos - 1] : '';
            const next = sentence[pos + t.key.length] || '';
            if (prev && !CN_STOP_CHARS.has(prev) && !CN_STOPWORDS.has(prev) &&
                known.has(prev + first) && countOccurrences(sentence, prev + first) >= t.total) {
              drop.add(t.key);
            }
            if (next && !CN_STOP_CHARS.has(next) && !CN_STOPWORDS.has(next) &&
                known.has(last + next) && countOccurrences(sentence, last + next) >= t.total) {
              drop.add(t.key);
            }
            if (drop.has(t.key)) break;
            pos = sentence.indexOf(t.key, pos + 1);
          }
          if (drop.has(t.key)) break;
        }
      });
    }

    // A term that never occurs outside one longer word is a fragment of
    // it (e.g. "卡尔文循" inside "卡尔文循环", "反应阶" inside "反应阶段",
    // "段发生" inside "阶段发生"). Raw n-gram counts are the evidence:
    // the longer word may have been dropped from the scored pool, so
    // pool-only superstring checks cannot see it. A term with at least
    // one standalone occurrence is kept.
    if (gramCounts) {
      for (const t of pool) {
        if (t.type !== 'cn' || drop.has(t.key) || t.key.length >= 6) continue;
        for (let extra = 1; extra <= 2 && t.key.length + extra <= 6; extra++) {
          const wantLen = t.key.length + extra;
          let covered = false;
          for (const [gram, count] of gramCounts) {
            if (gram.length !== wantLen || count < t.total) continue;
            if (gram.indexOf(t.key) === -1) continue;
            if (!isPlausibleWord(gram)) continue;
            covered = true;
            break;
          }
          if (covered) { drop.add(t.key); break; }
        }
      }
    }

    // A term should not end with the first character of a stronger term.
    const firstCharScore = new Map();
    for (const t of pool) {
      if (drop.has(t.key) || t.type !== 'cn') continue;
      const c = t.key[0];
      if (!firstCharScore.has(c) || firstCharScore.get(c) < weight(t)) firstCharScore.set(c, weight(t));
    }

    const chosen = [];
    for (const t of pool) {
      if (chosen.length >= limit) break;
      if (drop.has(t.key)) continue;
      if (t.type === 'cn') {
        const last = t.key[t.key.length - 1];
        const strong = firstCharScore.get(last) || 0;
        if (strong > weight(t) && strong >= weight(t) * 0.8) continue;
      }
      const d = t.display.toLowerCase();
      const clash = chosen.some((o) => {
        const od = o.display.toLowerCase();
        return od === d || od.includes(d) || d.includes(od);
      });
      if (clash) continue;
      chosen.push(t);
    }
    return chosen;
  }

  /* ====================================================================
     4. Summary
     ==================================================================== */

  const DEF_MARKER = /(?:\b(?:is|are|refers to|means|describes)\b|[是指称为即])/i;

  function scoreSentences(sentences, model) {
    const n = sentences.length;
    return sentences.map((text, i) => {
      const doc = model.docs[i];
      let sum = 0;
      const seen = new Set();
      for (const key of doc.bag.keys()) {
        if (seen.has(key)) continue;
        seen.add(key);
        const t = model.terms.get(key);
        if (!t) continue;
        sum += Math.log(1 + n / (1 + t.df));
      }
      let score = sum / Math.pow(Math.max(doc.tokens, 6), 0.55);
      score *= 1 + 0.3 * Math.exp(-i / 3);
      if (DEF_MARKER.test(text)) score *= 1.18;
      return { index: i, text, score, keys: new Set(doc.bag.keys()) };
    });
  }

  function buildSummary(sentences, model, target) {
    const ranked = scoreSentences(sentences, model).sort((a, b) => b.score - a.score);
    const picked = [];
    for (const cand of ranked) {
      if (picked.length >= target) break;
      let overlap = 0;
      for (const p of picked) {
        let shared = 0;
        for (const k of cand.keys) if (p.keys.has(k)) shared++;
        const union = cand.keys.size + p.keys.size - shared;
        overlap = Math.max(overlap, union ? shared / union : 0);
      }
      if (overlap > 0.55 && picked.length < ranked.length) continue;
      picked.push(cand);
    }
    picked.sort((a, b) => a.index - b.index);
    return picked.map((p) => p.text);
  }

  /* ====================================================================
     5. Definitions, masking
     ==================================================================== */

  function tidy(text) {
    let s = String(text).trim();
    s = s.replace(/^[\s,:;，、;；:—-]+/, '').replace(/[\s,;；，、:]+$/, '');
    s = s.replace(/\.$/, '');
    if (s.length > 170) s = s.slice(0, 167).replace(/[,;，；]\s*\S*$/, '') + '…';
    return s;
  }

  function definitionOf(term, sentence) {
    const lowerTerm = term.toLowerCase();
    const lowerSent = sentence.toLowerCase();
    const idx = lowerSent.indexOf(lowerTerm);
    if (idx < 0) return null;

    const after = sentence.slice(idx + term.length);
    const before = sentence.slice(0, idx);

    let m = after.match(/^\s*(?:,\s*)?(?:which\s+)?(?:refers to|refer to|means|describes|can be defined as|is defined as|is called)\s+([^.;!?]{12,170})/i);
    if (m) return tidy(m[1]);

    m = after.match(/^\s*(?:is|are|was|were)\s+(?:a|an|the)\s+([^.;!?]{12,170})/i);
    if (m) return tidy(m[1]);

    m = after.match(/^\s*(?:,\s*)?(?:是|指|即|是指|指的是|称为|叫做|是一种|是一类|定义为)\s*([^。；！？]{8,90})/);
    if (m) return tidy(m[1]);

    m = after.match(/^\s*[,，]\s*(?:an?|the)\s+([^.;!?]{12,170})/i);
    if (m) return tidy(m[1]);

    m = before.match(/(?:called|known as|termed|named)\s*$/i);
    if (m) {
      const clause = before.slice(0, m.index).replace(/^.*?(?:through|in|into|of|as|are|is|by|with)\s+/i, '');
      const cleaned = tidy(clause);
      if (cleaned.length >= 8) return cleaned;
    }

    m = before.match(/(?:称为|叫做|称作|指的是|是指)\s*$/);
    if (m) {
      const clause = tidy(before.slice(0, m.index));
      if (clause.length >= 4) return clause;
    }
    return null;
  }

  function countOccurrences(haystack, needle) {
    if (!needle) return 0;
    const h = haystack.toLowerCase();
    const n = needle.toLowerCase();
    let count = 0;
    let pos = 0;
    while ((pos = h.indexOf(n, pos)) !== -1) {
      count++;
      pos += n.length;
    }
    return count;
  }

  function maskSentence(sentence, term, windowSize) {
    const lower = sentence.toLowerCase();
    const idx = lower.indexOf(term.toLowerCase());
    if (idx < 0) return null;
    if (countOccurrences(sentence, term) !== 1) return null;

    let body = sentence;
    let start = 0;
    if (windowSize && sentence.length > windowSize) {
      const from = Math.max(0, idx - Math.floor(windowSize * 0.45));
      const to = Math.min(sentence.length, from + windowSize);
      body = (from > 0 ? '… ' : '') + sentence.slice(from, to) + (to < sentence.length ? ' …' : '');
      start = from > 0 ? idx - from + 2 : idx;
    }
    const at = body.toLowerCase().indexOf(term.toLowerCase(), Math.max(0, start - 2));
    if (at < 0) return null;
    return {
      before: body.slice(0, at),
      after: body.slice(at + term.length),
      text: body.slice(0, at) + '_____' + body.slice(at + term.length),
    };
  }

  /* ====================================================================
     6. Quiz construction
     ==================================================================== */

  function pickDistractors(pool, answer, count) {
    const isCJK = CJK_RE.test(answer.display);
    const candidates = pool.filter((t) => {
      if (t === answer) return false;
      if (CJK_RE.test(t.display) !== isCJK) return false;
      const a = answer.display.toLowerCase();
      const b = t.display.toLowerCase();
      return a !== b && !a.includes(b) && !b.includes(a);
    });
    shuffle(candidates);
    return candidates.slice(0, count);
  }

  function buildMcqs(pool, sentences, target) {
    const candidates = pool.slice(0, 12);
    const out = [];
    const used = new Set();

    for (const kw of candidates) {
      if (out.length >= target) break;
      if (used.has(kw.key)) continue;
      const sentence = sentences[kw.bestDoc];
      if (!sentence) continue;

      const def = definitionOf(kw.display, sentence);
      let prompt;
      let promptKind;

      if (def) {
        prompt = 'Which term matches this description? “' + def + '”';
        promptKind = 'definition';
      } else {
        const masked = maskSentence(sentence, kw.display, 230);
        if (!masked) continue;
        prompt = 'Which term completes this sentence from your notes? “' + masked.text + '”';
        promptKind = 'sentence';
      }

      const distractors = pickDistractors(candidates, kw, 3);
      if (distractors.length < 2) continue;

      out.push({
        id: 'm' + (out.length + 1),
        kind: promptKind,
        prompt: prompt,
        options: shuffle([kw.display, ...distractors.map((d) => d.display)]),
        answer: kw.display,
        term: kw.display,
        source: sentence,
      });
      used.add(kw.key);
    }

    return out;
  }

  function buildClozes(pool, sentences, target, mcqs) {
    const out = [];
    const usedSentences = new Set();
    const usedTerms = new Set();
    const candidates = [];
    const asked = new Set((mcqs || []).map((q) => q.term));

    pool.slice(0, 12).forEach((kw) => {
      for (const di of kw.docIds) {
        const sentence = sentences[di];
        if (!sentence || sentence.length < 22 || sentence.length > 220) continue;
        const masked = maskSentence(sentence, kw.display);
        if (!masked) continue;
        candidates.push({ kw, di, sentence, masked });
      }
    });

    candidates.sort((a, b) => {
      const ua = asked.has(a.kw.display) ? 1 : 0;
      const ub = asked.has(b.kw.display) ? 1 : 0;
      if (ua !== ub) return ua - ub;
      if (a.kw.score !== b.kw.score) return b.kw.score - a.kw.score;
      return a.di - b.di;
    });

    for (const c of candidates) {
      if (out.length >= target) break;
      if (usedTerms.has(c.kw.key)) continue;
      if (usedSentences.has(c.di)) continue;
      const display = c.kw.display;
      const isCJK = CJK_RE.test(display);
      const len = isCJK ? Array.from(display).length : display.replace(/[^A-Za-z]/g, '').length;
      out.push({
        id: 'c' + (out.length + 1),
        before: c.masked.before,
        after: c.masked.after,
        answer: display,
        accept: clozeVariants(display),
        hint: isCJK ? len + ' characters' : len + ' letters',
        source: c.sentence,
      });
      usedTerms.add(c.kw.key);
      usedSentences.add(c.di);
    }
    return out;
  }

  function clozeVariants(answer) {
    const set = new Set([answer]);
    set.add(answer.toLowerCase());
    set.add(answer.replace(/\s+/g, ' '));
    if (/s$/i.test(answer)) {
      set.add(answer.slice(0, -1));
      set.add(answer.slice(0, -1).toLowerCase());
    }
    return [...set];
  }

  function buildFlashcards(keywords, sentences, target) {
    const out = [];
    const usedSentences = new Set();
    for (const kw of keywords) {
      if (out.length >= target) break;
      const sentence = sentences[kw.bestDoc];
      if (!sentence) continue;
      const display = kw.display;
      if (out.some((c) => c.term.toLowerCase() === display.toLowerCase())) continue;
      const preferFresh = !usedSentences.has(kw.bestDoc);
      if (!preferFresh && out.length < target - 1 && keywords.length >= target) {
        // try a different sentence for this term
        let alt = -1;
        for (const di of kw.docIds) if (!usedSentences.has(di)) { alt = di; break; }
        if (alt >= 0) {
          out.push({ term: display, sentence: sentences[alt], source: alt });
          usedSentences.add(alt);
          continue;
        }
      }
      let text = sentence;
      if (text.length > 280) text = text.slice(0, 277).replace(/[,;，；]\s*\S*$/, '') + '…';
      out.push({ term: display, sentence: text, source: kw.bestDoc });
      usedSentences.add(kw.bestDoc);
    }
    return out;
  }

  /* ====================================================================
     7. analyze()
     ==================================================================== */

  function analyze(rawText) {
    const text = String(rawText || '');
    const result = {
      stats: { words: countWords(text), sentences: 0, keywords: 0 },
      sentences: [],
      keywords: [],
      summary: [],
      flashcards: [],
      mcqs: [],
      clozes: [],
      warnings: [],
    };

    const raw = splitSentences(text);
    const seen = new Set();
    const sentences = [];
    for (const piece of raw) {
      const s = piece.trim().replace(/\s+/g, ' ');
      if (!s || !isContentful(s)) continue;
      const dedupeKey = s.toLowerCase();
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      sentences.push(s);
    }

    result.sentences = sentences;
    result.stats.sentences = sentences.length;

    if (!sentences.length) {
      result.warnings.push('These notes are too short to work with. Add at least a few full sentences and try again.');
      return result;
    }

    const model = buildModel(sentences);
    const ranked = rankTerms(model.terms, sentences.length);

    for (const t of ranked) {
      let bestDoc = -1;
      let bestTf = -1;
      for (const [di, tf] of t.docs) {
        if (tf > bestTf) { bestTf = tf; bestDoc = di; }
      }
      t.bestDoc = bestDoc;
      t.docIds = [...t.docs.keys()].sort((a, b) => (t.docs.get(b) - t.docs.get(a)) || (a - b));
      t.count = t.total;
      t.definition = definitionOf(t.display, sentences[bestDoc]) || null;
      t.qscore = t.score * (t.definition ? 1.9 : 1) *
                 (t.type === 'phrase' || t.type === 'acronym' ? 1.12 : 1);
    }

    const keywords = pickTerms(ranked, 12, 'score', sentences, model.cjkGramCounts);
    const questionTerms = pickTerms(ranked, 20, 'qscore', sentences, model.cjkGramCounts);
    // Terms the notes actually define make the best study questions.
    questionTerms.sort((a, b) => {
      const da = a.definition ? 1 : 0;
      const db = b.definition ? 1 : 0;
      if (da !== db) return db - da;
      return b.qscore - a.qscore;
    });

    result.keywords = keywords.map((k) => ({
      key: k.key,
      display: k.display,
      score: k.score,
      count: k.total,
      type: k.type,
      sentences: k.docIds.map((di) => sentences[di]),
      bestDoc: k.bestDoc,
    }));
    result.stats.keywords = keywords.length;

    result.summary = buildSummary(sentences, model, 3);
    result.flashcards = buildFlashcards(questionTerms, sentences, 5);
    result.mcqs = buildMcqs(questionTerms, sentences, 5);
    result.clozes = buildClozes(questionTerms, sentences, 3, result.mcqs);

    if (sentences.length < 3) {
      result.warnings.push('Only ' + sentences.length + ' usable sentence' + (sentences.length === 1 ? '' : 's') +
        ' found, so the summary is shorter than three lines.');
    }
    if (result.flashcards.length < 5 || result.mcqs.length < 5 || result.clozes.length < 3) {
      result.warnings.push(
        'These notes are short, so we generated what we could: ' +
        result.flashcards.length + ' of 5 flashcards, ' +
        result.mcqs.length + ' of 5 multiple-choice questions and ' +
        result.clozes.length + ' of 3 fill-in-the-blank questions. ' +
        'Add more notes for a full set.'
      );
    }
    if (result.stats.words < 40 && !result.warnings.length) {
      result.warnings.push('These notes are quite short — the questions will be thin. Paste a longer section for better results.');
    }

    return result;
  }

  /* ====================================================================
     8. Grading
     ==================================================================== */

  function normalizeAnswer(value) {
    return String(value == null ? '' : value)
      .toLowerCase()
      .replace(/[\s"'“”‘’.,;:!?。，；：！？、（）()\[\]]/g, '');
  }

  function checkCloze(question, value) {
    const given = normalizeAnswer(value);
    if (!given) return false;
    return question.accept.some((a) => normalizeAnswer(a) === given);
  }

  function checkMcq(question, value) {
    return normalizeAnswer(value) === normalizeAnswer(question.answer);
  }

  function grade(quiz, answers) {
    const rows = [];
    let correct = 0;
    (quiz.mcqs || []).forEach((q) => {
      const given = (answers.mcq || {})[q.id] || '';
      const ok = checkMcq(q, given);
      if (ok) correct++;
      rows.push({ kind: 'mcq', question: q, given, ok });
    });
    (quiz.clozes || []).forEach((q) => {
      const given = (answers.cloze || {})[q.id] || '';
      const ok = checkCloze(q, given);
      if (ok) correct++;
      rows.push({ kind: 'cloze', question: q, given, ok });
    });
    return { correct, total: rows.length, rows };
  }

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  /* ====================================================================
     9. Sample notes
     ==================================================================== */

  const SAMPLE_NOTES = [
    'Photosynthesis in the Leaf',
    '',
    'Photosynthesis is the process by which green plants, algae, and some bacteria convert light energy into chemical energy stored in glucose. It happens mainly inside the chloroplast, an organelle found in large numbers in the cells of a leaf.',
    '',
    'Chlorophyll is the green pigment that absorbs light, mostly in the blue and red parts of the visible spectrum, and reflects green light. That is why leaves look green to us. Chlorophyll molecules sit in the thylakoid membranes, which are flattened sacs stacked into piles called grana.',
    '',
    'The light reactions take place in the thylakoid membrane. Absorbed light energy splits water molecules in a step called photolysis, and oxygen is released as a by-product. The energy captured here is stored in ATP and NADPH, two energy-carrying molecules that power the next stage.',
    '',
    'The Calvin cycle takes place in the stroma, the fluid that surrounds the thylakoids. There, the enzyme RuBisCO fixes carbon dioxide from the air into a small organic molecule. Using the ATP and NADPH produced by the light reactions, the Calvin cycle reduces that molecule and eventually builds glucose.',
    '',
    'Carbon dioxide enters the leaf through tiny pores called stomata. The same pores let oxygen escape, and they close when the plant needs to save water. Water and dissolved minerals travel up from the roots through the xylem.',
    '',
    'Several factors limit how fast photosynthesis can run: light intensity, carbon dioxide concentration, and temperature. At very high temperatures the enzymes that drive the Calvin cycle lose their shape and stop working, so the rate falls again.',
    '',
    'Photosynthesis matters because it feeds almost every food chain on Earth and supplies the oxygen in the air we breathe.',
  ].join('\n');

  /* ====================================================================
     10. Browser UI
     ==================================================================== */

  function init() {
    const $ = (id) => document.getElementById(id);

    const notesEl = $('notes');
    const wordCountEl = $('wordCount');
    const sentenceCountEl = $('sentenceCount');
    const sampleBtn = $('sampleBtn');
    const clearBtn = $('clearBtn');
    const generateBtn = $('generateBtn');
    const emptyState = $('emptyState');
    const results = $('results');
    const noticeEl = $('notice');
    const summaryList = $('summaryList');
    const summaryBadge = $('summaryBadge');
    const chipsEl = $('keywordChips');
    const kwDetail = $('kwDetail');
    const flashEl = $('flashcards');
    const mcqList = $('mcqList');
    const mcqCount = $('mcqCount');
    const clozeList = $('clozeList');
    const clozeCount = $('clozeCount');
    const submitBtn = $('submitBtn');
    const copyBtn = $('copyBtn');
    const printBtn = $('printBtn');
    const scoreCard = $('scoreCard');
    const scoreValue = $('scoreValue');
    const scoreBar = $('scoreBar');
    const scoreHeadline = $('scoreHeadline');
    const scoreBreakdown = $('scoreBreakdown');
    const reviewList = $('reviewList');
    const againBtn = $('againBtn');

    const STORAGE_KEY = 'note2quiz.notes.v1';
    const state = {
      quiz: null,
      answers: { mcq: {}, cloze: {} },
      submitted: false,
      activeKeyword: null,
    };

    /* ---------------------------------------------------------- helpers */

    function el(tag, className, text) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text != null) node.textContent = text;
      return node;
    }

    function escapeRegExp(s) {
      return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function highlight(text, term) {
      const frag = document.createDocumentFragment();
      if (!term) {
        frag.appendChild(document.createTextNode(text));
        return frag;
      }
      const re = new RegExp(escapeRegExp(term), 'gi');
      let last = 0;
      let m;
      while ((m = re.exec(text)) !== null) {
        if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        const mark = document.createElement('mark');
        mark.textContent = m[0];
        frag.appendChild(mark);
        last = m.index + m[0].length;
        if (m[0].length === 0) re.lastIndex++;
      }
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      return frag;
    }

    function saveNotes(value) {
      try {
        if (value) localStorage.setItem(STORAGE_KEY, value);
        else localStorage.removeItem(STORAGE_KEY);
      } catch (err) { /* storage may be disabled on file:// in some browsers */ }
    }

    let saveTimer = null;
    function scheduleSave(value) {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => saveNotes(value), 300);
    }

    function updateCounts() {
      const value = notesEl.value;
      const words = countWords(value);
      wordCountEl.textContent = words + (words === 1 ? ' word' : ' words');
      const sentences = splitSentences(value).filter(isContentful).length;
      sentenceCountEl.textContent = sentences + (sentences === 1 ? ' sentence' : ' sentences');
    }

    function showNotice(title, body, tone) {
      noticeEl.textContent = '';
      noticeEl.className = 'notice' + (tone === 'info' ? ' notice-info' : '');
      noticeEl.hidden = false;
      if (title) noticeEl.appendChild(el('strong', null, title));
      const p = el('p', null, body);
      noticeEl.appendChild(p);
    }

    function clearNotice() {
      noticeEl.hidden = true;
      noticeEl.textContent = '';
    }

    /* --------------------------------------------------------- rendering */

    function renderSummary(quiz) {
      summaryList.textContent = '';
      quiz.summary.forEach((line) => {
        summaryList.appendChild(el('li', null, line));
      });
      summaryBadge.textContent = quiz.summary.length + (quiz.summary.length === 1 ? ' line' : ' lines');
    }

    function renderKeywords(quiz) {
      chipsEl.textContent = '';
      kwDetail.hidden = true;
      kwDetail.textContent = '';
      state.activeKeyword = null;

      quiz.keywords.forEach((kw) => {
        const chip = el('button', 'chip');
        chip.type = 'button';
        chip.setAttribute('aria-pressed', 'false');
        chip.dataset.key = kw.key;
        chip.appendChild(el('span', null, kw.display));
        chip.appendChild(el('span', 'chip-count', String(kw.count)));
        chip.title = 'Show the source sentence';
        chipsEl.appendChild(chip);
      });
    }

    function showKeyword(key) {
      const quiz = state.quiz;
      if (!quiz) return;
      const kw = quiz.keywords.find((k) => k.key === key);
      if (!kw) return;

      const isOpen = state.activeKeyword === key;
      [...chipsEl.children].forEach((c) => {
        c.setAttribute('aria-pressed', String(!isOpen && c.dataset.key === key));
      });
      if (isOpen) {
        state.activeKeyword = null;
        kwDetail.hidden = true;
        kwDetail.textContent = '';
        return;
      }
      state.activeKeyword = key;

      kwDetail.textContent = '';
      const head = el('div', 'kw-detail-head');
      head.appendChild(el('span', 'kw-detail-term', kw.display));
      head.appendChild(el('span', 'kw-detail-meta',
        kw.count + (kw.count === 1 ? ' mention' : ' mentions') + ' · ' +
        kw.sentences.length + (kw.sentences.length === 1 ? ' sentence' : ' sentences')));
      kwDetail.appendChild(head);
      kw.sentences.slice(0, 4).forEach((sentence) => {
        const p = el('p');
        p.appendChild(highlight(sentence, kw.display));
        kwDetail.appendChild(p);
      });
      kwDetail.hidden = false;
    }

    function renderFlashcards(quiz) {
      flashEl.textContent = '';
      if (!quiz.flashcards.length) {
        flashEl.appendChild(el('p', 'hint', 'Not enough distinct terms for flashcards yet.'));
        return;
      }
      quiz.flashcards.forEach((card) => {
        const btn = el('button', 'flashcard');
        btn.type = 'button';
        btn.setAttribute('aria-pressed', 'false');
        btn.setAttribute('aria-label', 'Flashcard: ' + card.term + '. Activate to flip.');

        const inner = el('span', 'flash-inner');

        const front = el('span', 'flash-face flash-front');
        front.appendChild(el('span', 'flash-term', card.term));
        front.appendChild(el('span', 'flash-hint', 'Click to flip'));

        const back = el('span', 'flash-face flash-back');
        const text = el('span', 'flash-text');
        text.appendChild(highlight(card.sentence, card.term));
        back.appendChild(text);
        back.appendChild(el('span', 'flash-hint', 'From your notes'));

        inner.appendChild(front);
        inner.appendChild(back);
        btn.appendChild(inner);

        btn.addEventListener('click', () => {
          const flipped = btn.classList.toggle('is-flipped');
          btn.setAttribute('aria-pressed', String(flipped));
        });
        flashEl.appendChild(btn);
      });
    }

    function renderMcqs(quiz) {
      mcqList.textContent = '';
      mcqCount.textContent = quiz.mcqs.length + (quiz.mcqs.length === 1 ? ' question' : ' questions');

      if (!quiz.mcqs.length) {
        mcqList.appendChild(el('p', 'hint', 'Not enough terms to build multiple-choice questions.'));
        return;
      }

      quiz.mcqs.forEach((q, i) => {
        const wrap = el('div', 'q');
        wrap.dataset.qid = q.id;

        const stem = el('div', 'q-stem');
        stem.appendChild(el('span', 'q-num', String(i + 1)));
        stem.appendChild(el('span', 'q-text', q.prompt));
        wrap.appendChild(stem);

        const body = el('div', 'q-body');
        const options = el('div', 'options');
        q.options.forEach((opt, oi) => {
          const btn = el('button', 'option');
          btn.type = 'button';
          btn.dataset.opt = opt;
          btn.appendChild(el('span', 'opt-key', String.fromCharCode(65 + oi)));
          btn.appendChild(el('span', 'opt-label', opt));
          options.appendChild(btn);
        });
        body.appendChild(options);
        const fb = el('div', 'q-feedback');
        fb.hidden = true;
        body.appendChild(fb);
        wrap.appendChild(body);
        mcqList.appendChild(wrap);
      });
    }

    function renderClozes(quiz) {
      clozeList.textContent = '';
      clozeCount.textContent = quiz.clozes.length + (quiz.clozes.length === 1 ? ' question' : ' questions');

      if (!quiz.clozes.length) {
        clozeList.appendChild(el('p', 'hint', 'These notes did not give us enough sentences for fill-in-the-blank questions.'));
        return;
      }

      quiz.clozes.forEach((q, i) => {
        const wrap = el('div', 'q');
        wrap.dataset.qid = q.id;

        const stem = el('div', 'q-stem');
        stem.appendChild(el('span', 'q-num', String(i + 1)));
        const text = el('span', 'q-text');
        text.appendChild(document.createTextNode(q.before));
        text.appendChild(el('span', 'blank', '____'));
        text.appendChild(document.createTextNode(q.after));
        stem.appendChild(text);
        wrap.appendChild(stem);

        const body = el('div', 'q-body');
        const row = el('div', 'cloze-row');
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'cloze-input';
        input.autocomplete = 'off';
        input.spellcheck = false;
        input.setAttribute('aria-label', 'Answer for question ' + (i + 1));
        input.placeholder = 'Type the missing term';

        const check = el('button', 'btn btn-small', 'Check');
        check.type = 'button';

        row.appendChild(input);
        row.appendChild(check);
        row.appendChild(el('span', 'cloze-hint', '(' + q.hint + ')'));
        body.appendChild(row);
        const fb = el('div', 'q-feedback');
        fb.hidden = true;
        body.appendChild(fb);
        wrap.appendChild(body);
        clozeList.appendChild(wrap);

        const submitCloze = () => {
          if (state.answers.cloze[q.id] != null) return;
          const value = input.value.trim();
          if (!value) {
            input.focus();
            return;
          }
          state.answers.cloze[q.id] = value;
          const ok = checkCloze(q, value);
          input.disabled = true;
          check.disabled = true;
          check.classList.add('is-done');
          if (!ok) input.classList.add('is-wrong');

          const fb = wrap.querySelector('.q-feedback');
          fb.hidden = false;
          fb.className = 'q-feedback ' + (ok ? 'ok' : 'bad');
          fb.textContent = '';
          fb.appendChild(el('span', null, ok ? 'Correct.' : 'Not quite.'));
          if (!ok) {
            fb.appendChild(el('span', 'answer-term', 'Answer: ' + q.answer));
          }
          fb.appendChild(el('span', 'src', 'Source: “' + q.source + '”'));
        };

        check.addEventListener('click', submitCloze);
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            submitCloze();
          }
        });
      });
    }

    function renderQuiz(quiz) {
      state.quiz = quiz;
      state.answers = { mcq: {}, cloze: {} };
      state.submitted = false;
      state.activeKeyword = null;

      renderSummary(quiz);
      renderKeywords(quiz);
      renderFlashcards(quiz);
      renderMcqs(quiz);
      renderClozes(quiz);

      scoreCard.hidden = true;
      results.hidden = false;
      emptyState.hidden = true;
    }

    /* ------------------------------------------------------------ events */

    chipsEl.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      showKeyword(chip.dataset.key);
    });

    mcqList.addEventListener('click', (e) => {
      const btn = e.target.closest('.option');
      if (!btn || btn.disabled) return;
      const wrap = btn.closest('.q');
      const qid = wrap.dataset.qid;
      const quiz = state.quiz;
      const q = quiz.mcqs.find((item) => item.id === qid);
      if (!q || state.answers.mcq[qid] != null) return;

      const picked = btn.dataset.opt;
      state.answers.mcq[qid] = picked;
      const ok = picked === q.answer;

      [...wrap.querySelectorAll('.option')].forEach((b) => {
        b.disabled = true;
        if (b.dataset.opt === q.answer) b.classList.add('is-correct');
        else if (b.dataset.opt === picked) b.classList.add('is-wrong');
        else b.classList.add('is-dim');
      });

      const fb = wrap.querySelector('.q-feedback');
      fb.hidden = false;
      fb.className = 'q-feedback ' + (ok ? 'ok' : 'bad');
      fb.textContent = '';
      fb.appendChild(el('span', null, ok ? 'Correct.' : 'Not quite.'));
      if (!ok) fb.appendChild(el('span', 'answer-term', 'Answer: ' + q.answer));
    });

    function generate(scroll) {
      const text = notesEl.value.trim();
      if (!text) {
        results.hidden = true;
        emptyState.hidden = true;
        showNotice('Nothing to work with yet', 'Paste some notes first, or click “Use sample notes”.');
        notesEl.focus();
        return;
      }

      const quiz = analyze(text);

      if (!quiz.sentences.length) {
        results.hidden = true;
        emptyState.hidden = false;
        showNotice('Notes too short', quiz.warnings[0] || 'Add a few full sentences and try again.');
        return;
      }

      renderQuiz(quiz);

      let target = results;
      if (quiz.warnings.length) {
        showNotice('Notes on the short side', quiz.warnings.join(' '));
        target = noticeEl;
      } else {
        clearNotice();
      }

      if (scroll !== false) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function submitQuiz() {
      if (!state.quiz) return;
      const quiz = state.quiz;
      const unanswered = quiz.mcqs.filter((q) => state.answers.mcq[q.id] == null).length +
                         quiz.clozes.filter((q) => state.answers.cloze[q.id] == null).length;

      const score = grade(quiz, state.answers);
      state.submitted = true;

      scoreValue.textContent = score.correct + ' / ' + score.total;
      const pct = score.total ? Math.round((score.correct / score.total) * 100) : 0;
      scoreBar.style.width = pct + '%';
      scoreBar.classList.toggle('is-low', pct < 50);

      let headline;
      if (pct === 100) headline = 'Perfect score. The notes went in.';
      else if (pct >= 75) headline = 'Solid work — check the misses below.';
      else if (pct >= 50) headline = 'Halfway there. Worth a second pass.';
      else headline = 'These notes need another read before the quiz.';
      scoreHeadline.textContent = headline;

      const mcqTotal = quiz.mcqs.length;
      const mcqRight = score.rows.filter((r) => r.kind === 'mcq' && r.ok).length;
      const clozeTotal = quiz.clozes.length;
      const clozeRight = score.rows.filter((r) => r.kind === 'cloze' && r.ok).length;
      let breakdown = 'Multiple choice ' + mcqRight + '/' + mcqTotal +
                      ' · Fill in the blank ' + clozeRight + '/' + clozeTotal;
      if (unanswered) breakdown += ' · ' + unanswered + ' left blank (counted wrong)';
      scoreBreakdown.textContent = breakdown;

      reviewList.textContent = '';
      const wrong = score.rows.filter((r) => !r.ok);
      if (!wrong.length) {
        reviewList.appendChild(el('p', 'review-empty', 'Nothing to review — every question was correct.'));
      } else {
        wrong.forEach((row, i) => {
          const item = el('div', 'review-item');
          const qText = row.kind === 'mcq'
            ? row.question.prompt
            : 'Fill in the blank: “' + row.question.before + '_____' + row.question.after + '”';
          item.appendChild(el('div', 'review-q', (i + 1) + '. ' + qText));

          const given = row.given ? '“' + row.given + '”' : 'blank';
          const ans = el('div', 'review-line');
          ans.appendChild(el('span', null, 'Your answer: '));
          ans.appendChild(el('span', 'your', given));
          ans.appendChild(el('span', null, '  ·  Correct: '));
          ans.appendChild(el('span', 'right', row.question.answer));
          item.appendChild(ans);

          if (row.question.source) {
            item.appendChild(el('div', 'review-line', 'From: “' + row.question.source + '”'));
          }
          reviewList.appendChild(item);
        });
      }

      scoreCard.hidden = false;
      scoreCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function practiceAgain() {
      const quiz = state.quiz;
      if (!quiz) return;
      shuffle(quiz.mcqs);
      quiz.mcqs.forEach((q) => shuffle(q.options));
      shuffle(quiz.clozes);

      state.answers = { mcq: {}, cloze: {} };
      state.submitted = false;
      renderMcqs(quiz);
      renderClozes(quiz);
      scoreCard.hidden = true;
      mcqList.closest('.card').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function buildResultsText() {
      const quiz = state.quiz;
      if (!quiz) return '';
      const lines = [];
      lines.push('Note2Quiz — results');
      lines.push('');

      lines.push('SUMMARY');
      quiz.summary.forEach((s, i) => lines.push((i + 1) + '. ' + s));
      lines.push('');

      lines.push('KEYWORDS');
      lines.push(quiz.keywords.map((k) => k.display).join(', '));
      lines.push('');

      lines.push('FLASHCARDS');
      quiz.flashcards.forEach((c) => lines.push('- ' + c.term + ': ' + c.sentence));
      lines.push('');

      lines.push('MULTIPLE CHOICE');
      quiz.mcqs.forEach((q, i) => {
        lines.push((i + 1) + '. ' + q.prompt);
        q.options.forEach((opt, oi) => lines.push('   ' + String.fromCharCode(65 + oi) + ') ' + opt));
        lines.push('   Answer: ' + q.answer);
      });
      lines.push('');

      lines.push('FILL IN THE BLANK');
      quiz.clozes.forEach((q, i) => {
        lines.push((i + 1) + '. ' + q.before + '_____' + q.after);
        lines.push('   Answer: ' + q.answer);
      });

      if (state.submitted) {
        const score = grade(quiz, state.answers);
        lines.push('');
        lines.push('SCORE: ' + score.correct + ' / ' + score.total);
        score.rows.filter((r) => !r.ok).forEach((r) => {
          lines.push('  Missed: ' + r.question.answer + (r.given ? ' (you said “' + r.given + '”)' : ' (left blank)'));
        });
      }
      return lines.join('\n');
    }

    function fallbackCopy(text) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      document.body.removeChild(ta);
      return ok;
    }

    async function copyResults() {
      const text = buildResultsText();
      if (!text) return;
      let ok = false;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(text);
          ok = true;
        } catch (err) { ok = false; }
      }
      if (!ok) ok = fallbackCopy(text);

      const original = copyBtn.textContent;
      copyBtn.textContent = ok ? 'Copied' : 'Copy failed';
      copyBtn.classList.toggle('is-copied', ok);
      setTimeout(() => {
        copyBtn.textContent = original;
        copyBtn.classList.remove('is-copied');
      }, 1800);
    }

    /* ------------------------------------------------------------- wiring */

    notesEl.addEventListener('input', () => {
      updateCounts();
      scheduleSave(notesEl.value);
    });

    sampleBtn.addEventListener('click', () => {
      notesEl.value = SAMPLE_NOTES;
      updateCounts();
      saveNotes(SAMPLE_NOTES);
      generate(true);
    });

    clearBtn.addEventListener('click', () => {
      notesEl.value = '';
      updateCounts();
      saveNotes('');
      results.hidden = true;
      emptyState.hidden = false;
      clearNotice();
      scoreCard.hidden = true;
      notesEl.focus();
    });

    generateBtn.addEventListener('click', () => generate(true));
    submitBtn.addEventListener('click', submitQuiz);
    againBtn.addEventListener('click', practiceAgain);
    copyBtn.addEventListener('click', copyResults);
    printBtn.addEventListener('click', () => global.print());

    document.addEventListener('keydown', (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.key !== 'Enter') return;
      if (e.target && e.target.closest && e.target.closest('#clozeList')) return;
      generate();
    });

    // Restore last session.
    let saved = '';
    try { saved = localStorage.getItem(STORAGE_KEY) || ''; } catch (err) { saved = ''; }
    if (saved) {
      notesEl.value = saved;
      updateCounts();
      generate(false);
    } else {
      updateCounts();
    }
  }

  /* ====================================================================
     11. Export for tests
     ==================================================================== */

  const api = {
    analyze,
    splitSentences,
    countWords,
    grade,
    checkCloze,
    checkMcq,
    normalizeAnswer,
    SAMPLE_NOTES,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.Note2Quiz = api;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
