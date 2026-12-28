// Decides what is worth asking. Every question made without AI passes through
// here, so a cut-off sentence, a slide footer or "Where m" never becomes one.
// Pure text rules, no DOM.
//
//   soundFact(s)          a sentence that can stand alone on a quiz card
//   strictFact(s)         the same, for text read out of a file
//   soundTerm(term, def)  a real term with a real meaning
//   conceptsOf(topics)    the ideas a reviewer keeps coming back to
//   listsOf(topic), tablesOf(topic)  lists and tables found in the lesson

export const words = (s) => String(s).split(/\s+/).filter(Boolean);
const letters = (s) => (String(s).match(/\p{L}/gu) || []).length;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// A sentence never ends on one of these, so the rest of it is missing.
export const DANGLING = /(?:^|\s)(?:an?|the|of|to|in|on|at|by|for|from|with|without|and|or|but|nor|is|are|was|were|be|been|being|has|have|had|that|which|who|whose|as|if|than|then|its|their|his|her|my|our|your|these|those|not|cannot|will|may|might|must|should|would|could|into|onto|between|among|because|when|where|while|until|unless|modified|existing|different|each|every|e\.g\.?|i\.e\.?|such as|several|various|exactly|so|we|he|she|they|i|using|called|via|per|about|over|under|there is|there are)[,.;]?$/i;
const VERB = /\b(?:is|are|was|were|has|have|had|can|cannot|must|should|will|does|do|did|may|uses?|used|contains?|consists?|requires?|means|refers|denotes?|represents?|allows?|provides?|returns?|takes?|takes|makes?|gives?|runs?|sorts?|stores?|occurs?|becomes?|depends?|determines?|produces?|creates?|causes?|includes?|follows?|finds?|merges?|divides?|works?|needs?|keeps?|moves?|performs?|switch(?:es)?|accepts?|computes?|helps?|leads?|led|began|became|wrote|founded|established|won|invented|discovered|found|made|built|converts?|absorbs?|releases?|contributes?|explores?|visits?|yields?|assumes?|removes?|reduces?|increases?|decreases?|happens?|carries|covers?|holds?|shows?|grows?|changes?|points?|belongs?|supports?|inherits?|extends?|overrides?|compares?|checks?|measures?|describes?|defines?|controls?|affects?|prevents?|forms|spreads?|signed|declared|died|discusses|lies|lives?|serves?|exists?|remains?|results?|started|ended|killed|joined)\b/i;
// Any other verb, in a full sentence: "The heart pumps blood to ..."
const PLAIN_VERB = /^(?:The|An?|Each|Every)\s(?:(?!of\b)[\p{L}-]+\s){1,2}\p{Ll}{3,}(?:s|ed)\s(?:the|an?|to|by|in|into|on|from|with|through|\p{Ll}+ly|blood|water|energy)\b.*\.$/u;
// Talks about the page, the class or the reader instead of the subject.
const ABOUT_PAGE = /\b(?:as (?:stated|mentioned|noted|said|explained) (?:earlier|before|above)|in our case|(?:above|before)-?mentioned|(?:algorithms?|methods?|functions|steps|rules|cases|described) above|figure \d+|we are only|(?:is|are) shown in|now (?:represents?|contains?|has|have|holds?|points?|becomes?)|as (?:shown|illustrated|seen)|(?:shown|illustrated|figure|diagram|table|example|picture|image|list(?:ed)?|code|snippet|formula|equation|array|theorems?|graph|problem)s? (?:below|above|on the (?:left|right|next))|the (?:simulation|circuit|method|steps?|code|values?) below|we can now|the values? (?:calculated|obtained|computed)|we (?:now )?define|(?:above|following|given|previous|next|this|our) (?:figure|diagram|table|examples?|picture|image|code|snippet|formula|equation|array|graph|slide|lesson|section|handout|lecture|module|sample|exercise|problem|expressions?|decimal values)|see (?:the )?(?:figure|table|page|slide|also|following)|previously|we (?:will|have|discussed|saw|now)|let(?:'|’|ʼ)?s|let us|recall|click|https?:|www\.|prepared by|all rights reserved|students? will|by the end of|at the end of (?:the|this) (?:session|lesson|chapter|lecture)|in (?:the|this) (?:above )?example|good luck|submit|take note|as mentioned|mentioned above|discussed (?:above|below|later|earlier)|later on|hint|this (?:scenario|case|problem|approach|way|example|manner|purpose)|these cases|(?:in|from|on) the \w+ (?:below|above)|we already)\b|(?:^|,\s)this\b/i;
const TO_READER = /\b(?:you|your|yours|yourself|i|me|my|cmsc ?\d+|don['’ʼ]?t have to|make sure|feel free|please)\b/i;
// "Convert the number to ..." tells the student to do something; it is a step, not a fact.
const COMMAND = /^(?:(?:then|next|first|finally|now|also),? )?(?:convert|assign|compute|calculate|solve|find|get|give|draw|write|perform|evaluate|substitute|simplify|prove|show|map|align|combine|multiply|divide|add|subtract|repeat|pad|group|read|take|use|put|insert|select|choose|pick|identify|determine|explain|describe|discuss|define|list|enumerate|state|derive|design|implement|create|make|modify|fix|set|run|open|type|press|enter|check|consider|assume|suppose|note|remember|examine|move|start|stop|complete|apply|express|rewrite|obtain|plot|trace|verify|review|study|refer|look|try|do|let|have|connect|rearrange|estimate|construct|declare|import|override|differentiate|know|understand|learn|instead|go|keep|swap|compare|increment|return|call|mark|remove|delete|place|copy|count|sort|search|build|change|follow|continue|expand|factor|round|subtract|replace|save|download|upload|submit|answer|fill|match|choose)\s+(?!(?:is|are|was|were|sort|search|sorts|has|can|uses?|runs?|does|method|methods|operations?|function|functions|algorithm|algorithms|trees?|cells?)\b)/i;
export const isCommand = (s) => COMMAND.test(String(s).trim());
// "To learn hashing", "At the end of the session ..." : a goal of the lesson
export const isObjective = (s) => /^(?:[-•●*]\s*)?to (?:know|learn|understand|be able|represent|perform|identify|discuss|define|introduce|explain|describe|appreciate|apply|differentiate|familiari[sz]e|review|study|implement|analy[sz]e)\b/i.test(s) || /^at the end of (?:the|this)\b|\bshould be able to:?$/i.test(s);

const LOOSE_START = /^(?:in addition|furthermore|examples?,|as a whole|doing (?:so|this|that)|and|or|but|so|then|because|which|that|if so|thus|therefore|hence|also|however|moreover|instead|else|otherwise|similarly|likewise|for example|for instance|e\.g|i\.e|this|these|those|they|he|she|there|here|such|both|same|where|since|like in|in the method|as a result|in other words|on the other hand|first one|second is|lastly|typically, the|some of|one of these|other|another|most probably|maybe|our|among the|now|we already|aside from|altogether|using (?:this|these|the above)|with this|for this|in this|from (?:this|the previous)|if so|unlike in|only then|what|how|why|when are|who)\b/i;

function balanced(s) {
  for (const [a, b] of ['()', '[]', '“”']) if (s.split(a).length !== s.split(b).length) return false;
  return s.split('"').length % 2 === 1;
}

// Leftovers of a word whose joined letters were lost: "compu ng", " me".
const BROKEN = /[\u0000-\u0008\u000b-\u001f\uFFFD]/;

export function soundFact(s) {
  s = String(s).trim();
  return words(s).length >= 4 && s.length >= 20 && s.length <= 300 && !BROKEN.test(s) && !DANGLING.test(s) && !/[?:,;(\-–—=]$/.test(s) && balanced(s);
}

// "An incremental method that divides the interval in half" names a thing and
// says nothing of it; "Q(t+1) is always the same" lost what it was about.
const VERBS = new RegExp(VERB.source, 'gi');
function lostSubject(s) {
  const at = s.search(/\b(?:that|which|whose|where|who)\b/i);
  const first = s.search(VERB);
  if (at > 0 && first > at && (s.match(VERBS) || []).length <= (s.match(/\b(?:that|which|whose|where|who)\b/gi) || []).length) return true;
  // "Circuit that compares A and B, and determines ...": a name with no statement
  if (/^\p{Lu}[\p{L}\s-]{2,40}?\s(?:that|which)\s/u.test(s) && !/[.!]$/.test(s) && !/^(?:the|an?|any|every|each|all|no)\s/i.test(s)) return true;
  if (/^[IVX]{2,}\s(?:is|are)\b/.test(s)) return true; // a lone V, misread
  return words(s).length <= 7 && /^\p{L}{0,2}\(?[^\s]*[()=+]\S*\s+(?:is|are)\s/u.test(s);
}

// "Below are some examples", "(Some use ...)", "Step 2: ... was not given in the problem"
const PAGE_TALK = /\s\S \S$|^(?:below|above|results?\s*:|\(|step \d+\s*:|as (?:discussed|we)|one way to)|\b(?:in the (?:previous|next|last|given) \w+|in the problem|(?:do|derive|show|see|solve|prove|get) this)\b/i;

// Half a statement: "Would have to wait ...", "When a thread runs, other threads",
// "When two classes share attributes, but each have their own".
const HALF = /,\swhere (?:each|every|the|an?)\s\p{L}+$|^[^:.]{1,40}:\s(?:if|when|while)\b|^(?:[^:.]{1,50}:\s+)?(?:would|could|cannot|can|may|might|must|should|will)\s|,\s(?:the|an?|other|all|any|its|their)(?:\s\p{Ll}+){1,2}$|^(?:when|if|while|once)\b[^,]*,\s(?:but|and|or)\b[^,]*$/iu;
// "Animation to create an illusion": a purpose, no statement. "A shapes can ...": a slip.
const NO_CLAIM = /^If\s(?!.*\bthen\b)[^,]*$|^(?:First|Second|Third|Last|Lastly|Next|Then|Finally),\s|^\p{Lu}\p{Ll}+ing (?:what|how|whether|which)\b|^[^:]{2,30}:\s[^:]{2,40}:\s|^\p{Lu}\p{L}+ to \p{Ll}+ (?!.*\b(?:is|are|can|has|have|means|needs?|requires?|must|should|will)\b)|^An? \p{Ll}+[^sui\s]s (?:can|are|have|were|do)\b/u;
// What a sample program is about: "A pet has a name and an age."
export const isModel = (s) => /^(?:an?|each|every|the)\s(?:\p{L}+\s){1,3}has\s(?:an?|its|his|her|their)\s(?:\p{Ll}+\s)?name(?:\s*[,.]|\s(?:and|or)\b|$)|\bcan be known by (?:anyone|everyone|all)\b/iu.test(String(s).trim());

export function strictFact(s) {
  s = String(s).trim();
  const n = words(s).length;
  if (HALF.test(s) || NO_CLAIM.test(s) || isModel(s)) return false;
  return soundFact(s) && n >= 5 && n <= 45 && (/^[“"(]?\p{Lu}/u.test(s) || /^\p{Ll}\w*[._(]/u.test(s)) && (VERB.test(s.replace(/\([^()]*\)|\p{Lu}\p{L}*/gu, '')) || PLAIN_VERB.test(s)) && !/\p{L}- \p{L}/u.test(s)
    && !LOOSE_START.test(s) && !PAGE_TALK.test(s) && !isCommand(s) && !isObjective(s) && !ABOUT_PAGE.test(s) && !TO_READER.test(s)
    // a heading run into its text, or a condition followed by an order
    && !/\p{Ll}\)? (?:The|An|In|If|It|This|These|From|To|For|When|Convert|We|You)\s/u.test(s) && !isCommand(s.replace(/^(?:If|When|After|Before|While|Under|\w+ing)\b.*?,\s*/, ''))
    // a formula that lost its small letters, or a function signature
    && !/\w \)|\w\( |\b(\w) [−–+-] \1\b/.test(s)
    && !/^[^:]{1,40}:\s*\(/.test(s) && !/[●○■▪•→⇒?]|\.{3}|…|->/.test(s) && !/^(?:[\p{Lu}\d][\p{Lu}\d]+\s){3}/u.test(s)
    // the verb has to have a subject: "Uses a single hash function" has none
    && !lostSubject(s)
    && !/^(?:Require|Sometimes|Always|Usually|Never|Often|Changes|Converges?|Diverges?|Uses|Passes|Has|Works|Contains|Consists|Requires|Means|Refers|Denotes|Represents|Allows|Provides|Returns|Takes|Makes|Gives|Runs|Stores|Occurs|Becomes|Depends|Determines|Produces|Creates|Causes|Includes|Follows|Finds|Works|Needs|Keeps|Moves|Performs|Computes|Helps|Contributes|Converts|Shows|Alters|Holds|Adds|Used|Added|Needed|Obtained|Implemented|Based|Given|Is|Are|Was|Were|Has|Have|Can|May|Will|Must|Should|Does|Do|Of|Than|Be|Been|Not)\s/.test(s);
}

// Words that head a line but name nothing.
const NOT_A_TERM = /^(?:where|since|if|when|while|although|because|for|in|on|at|as|to|by|with|from|given|let|every|each|any|some|other|another|no|not|using|this|that|these|those|it|its|there|here|and|or|but|so|then|than|note|e\.?g|i\.?e|ex|according|based|after|before|during|like|unlike|another|most|both|all|what|how|why|who|which|perspective of|purpose of|use of|role of|result of|reason of)\b/i;
const EMPTY_TERM = /^(?:(?:simple|general|basic|main|common|sample|other|more|first|second|third|last|next|final|new|old|same|simplest|best|worst|average|possible|important|key|special|specific|expected|actual|current|initial|the|some|an?)[\s-]*)*(?:advantages?|disadvantages?|types?|kinds?|parts?|examples?|cases?|forms?|steps?|properties|property|notes?|objectives?|goals?|results?|solutions?|problems?|problem domain|answers?|values?|inputs?|outputs?|names?|descriptions?|definitions?|formulas?|equations?|functions?|methods?|operations?|features?|characteristics?|uses?|purposes?|reasons?|pros|cons|facts?|ideas?|things?|codes?|tasks?|topics?|lessons?|chapters?|references?|sources?|requirements?|instructions?|directions?|time|size|number|count|total|sum|date|author|title|keywords?|warnings?|tips?|hints?|summary|conclusion|introduction|overview|background|questions?|sides?|(?:left|right)(?:[- ]hand)? sides?|first|second|third|one|two|step \d+|code above|code below|constraints?|variables?|parameters?|arguments?|runtime|complexity|in general|recall|remember|address|email|room|schedule|instructor|professor|semester)$/i;

export function soundTerm(term, def) {
  term = String(term).trim();
  def = String(def).trim();
  return letters(term) >= 1 && words(term).length <= 7 && !NOT_A_TERM.test(term) && !EMPTY_TERM.test(term)
    && !/[?!:;,{}=]/.test(term) && balanced(term) && !/\b(?:above|below|following|listed|given)\b/i.test(term)
    && !/^\d+$/.test(term) && !BROKEN.test(term + def)
    && def.length >= 3 && !DANGLING.test(def) && !/[?:,(]$/.test(def) && balanced(def);
}

export function strictTerm(term, def) {
  // "Can be used to: ...", "y r: 204 ..." (labels of a drawing), "Final class: if it is ..."
  if (/^(?:can|could|may|must|should|will|would|has|have|had|is|are|was|were|does|do)\b/i.test(term) || /^\S{1,2}(?:\s\S{1,2})+$/.test(String(term).trim())) return false;
  if (/,\s(?:where|which|such that|so that|in which|and)(?:\s\S+){1,3}$/i.test(def) && !VERB.test(def.replace(/^.*,\s/, ''))) return false; // cut off
  if (/^(?:if|when|while)\b|^[–—-]\s|^\d+\s\p{Lu}/iu.test(String(def).trim())) return false;
  return soundTerm(term, def) && !/\p{L}- \p{L}/u.test(def) && !/\b(?:two|three|four|five|connecting|having)$/i.test(def) && words(def).length >= 3 && !/^(?:of|to|that|which|who|has|have|must|should|can|will|may)\b/i.test(def)
    // "Roots: the values calculated", "Edges: E is the edge set and its elements"
    && (/[()=+]/.test(def) || [...stems(def)].some((w) => !GENERIC.has(w) && !VERBISH.has(w))) && !/^\S is\b|\bits elements\b|[¢£¥]/.test(def)
    && !(isCommand(def) && !/(?:[ts]ion|ing|ment)$/i.test(term)) && !/^[IVX]{2,}$/.test(term)
    && !TO_READER.test(def) && !ABOUT_PAGE.test(def) && !/^[^a-z]*$/.test(def) && !/^\(/.test(def)
    // "insert – O(1) delete min – O(n)": two entries run together
    && !/\s[–—]\s\S+\s*(?:\S+\s*){0,3}[–—]\s/.test(' ' + def) && !/\s[–—-]\s*O\(/.test(def);
}

// Headings over things to do or read past: their sentences are not facts to know.
export const NOT_LESSON = /\b(?:objectives?|learning (?:outcomes?|experiences?|goals?)|expected (?:learning )?outcomes?|practice problems?|sample problems?|problem domain|problem set|drills?|tasks?|exercises?|seat ?work|activit(?:y|ies)|assignments?|homework|instructions?|requirements|submission|grading|criteria|references?|bibliography|first java program|user interface|toolbar|reminders?|worked examples?|examples?|sample (?:run|output|code|program))\b/i;

// ------------------------------------------------------------- concepts

const STOP = new Set('well true false a an the of to in on at by for from with without and or but nor is are was were be been being it its this that these those as into onto than then so such not no can cannot will would should could may might must has have had do does did which who whom whose what when where why how all any each every some most more less least very also only just their there they them he she we you your our his her i if because about over under between among through during before after up down out off again further once both same other another one two three several many few much own per via etc e.g i.e while until unless although though however therefore thus hence still yet either neither whether within across against along around upon using like unlike else even ever never always often usually sometimes typically generally basically simply actually really quite rather too already now here'.split(' '));
const GENERIC = new Set('algorithm algorithms unique core pillar pillars chair feature features back backs example examples thing things way ways kind kinds type types part parts use uses case cases time times number numbers value values result results set sets item items problem problems order group name names word words form forms line lines point points place side end start step steps note notes fact facts term terms day days year years people person lot amount level levels different new old good bad big small large long short high low first second third last next previous current given following above below important common specific particular certain available possible able main general single whole total simple easy hard similar various certain right left real present past addition purpose reason idea information data size length base process system method methods function functions operation operations object objects element elements input inputs output outputs state states position positions location variable variables area body range program code class classes'.split(' '));
const VERBISH = new Set('correspond corresponds formed merge merges counting divide divides divided conquer solve solves use uses used contain contains consist consists require requires mean means refer refers denote denotes represent represents allow allows provide provides return returns take takes make makes give gives run runs store stores occur occurs become becomes depend depends determine determines produce produces create creates cause causes include includes follow follows find finds work works need needs keep keeps move moves perform performs accept accepts compute computes help helps lead leads led began became wrote found made built convert converts say says get gets got go goes put puts come comes look looks know known call called see seen want try show shows shown let happen happens set describe describes defined define defines visit visits explore explores yield yields assume assumes remove removes reduce reduces increase increases decrease decreases carry carries cover covers hold holds change changes belong belongs exist exists start starts started end ends ended switch switches compare compares combine combines add adds added split splits stay stays turn turns enter enters apply applies serve serves share shares act acts pass passes obtain obtained derive derived interact interacts pick picks sign signed join joined split based located related stored set sorted sorts sort connect connects calculate calculated compute call calls'.split(' '));
const stem = (w) => w.toLowerCase().replace(/^(vert|vort|cort)ices$/, '$1ex').replace(/^(matr|append)ices$/, '$1ix').replace(/^indices$/, 'index').replace(/^(\p{L}{3,}?)(?:(\p{L})\2)?ing$/u, (m, a, b) => a + (b || '')).replace(/[’']s$/, '').replace(/ies$/, 'y').replace(/([^aeiou])oes$/, '$1o').replace(/(ss|x|ch|sh)es$/, '$1').replace(/(ss|us|is)$/, '$1').replace(/([^su])s$/, '$1');
export const stems = (s) => new Set((String(s).match(/[\p{L}\p{N}]+/gu) || []).map(stem).filter((w) => !STOP.has(w)));

// Runs of words with no small words, verbs or punctuation in between.
export function phrases(s) {
  const out = [];
  for (const part of String(s).split(/[^\p{L}\p{N}\s'’\-.()]|[.](?=\s|$)|[()]/u)) {
    let run = [];
    const flush = () => { if (run.length) out.push(run.join(' ')); run = []; };
    for (const w of part.split(/\s+/).filter(Boolean)) {
      if (!run.length && /^\p{Ll}{3,}ing$/u.test(w)) continue; // "specifying time complexity"
      const k = w.toLowerCase();
      if (STOP.has(k) || VERBISH.has(k) || /^\d/.test(w) || /ly$/.test(k) && k.length > 4 || w.length < 2) flush();
      else run.push(w);
    }
    flush();
  }
  return out;
}

// Ideas a wrong choice can be drawn from. weight 3: a term with a meaning,
// 2: a topic name or a phrase several notes share.
export function conceptsOf(topics, okTerm = () => true) {
  const all = new Map(); // stems -> concept
  const put = (text, topic, weight, def = '') => {
    text = text.replace(/^[\s'’.-]+|[\s'’.-]+$/g, '');
    const key = [...stems(text)].join(' ');
    if (!key || /:/.test(text) || words(text).length > 4 || letters(text) < 2) return;
    const have = all.get(key);
    if (have) { have.weight = Math.max(have.weight, weight); have.topics.add(topic); if (!have.def) have.def = def; } else all.set(key, { text, key, topic, weight, def, topics: new Set([topic]) });
  };
  for (const t of topics) for (const x of t.terms) if (okTerm(x, t)) put(x.term.replace(/\s*\([^)]*\)/g, ''), t.id, 3, x.def);
  for (const t of topics) {
    const bare = t.title.replace(/^(?:chapter|unit|lesson|module|part|topic)\s*[\dIVX]*\s*[:.\-–—]*\s*/i, '');
    if ((t.pages || '').startsWith(t.title)) continue; // only the file's name
    if (words(bare).length <= 3 && !NOT_LESSON.test(bare) && !/\d/.test(bare) && !STOP.has(bare.toLowerCase().split(' ')[0]) && !isCommand(bare) && !EMPTY_TERM.test(bare) && !/\b(?:and|or|of|in|to|for|vs)\b/i.test(bare)) put(bare, t.id, 2);
  }
  const seen = new Map();
  for (const t of topics) {
    for (const s of [...t.facts, ...t.terms.map((x) => x.def), ...t.remember]) {
      for (const p of new Set(phrases(s))) {
        const w = p.split(' ');
        if (w.length > 3 || (w.length === 1 && (GENERIC.has(w[0].toLowerCase()) || w[0].length < 4)) || w.every((x) => GENERIC.has(x.toLowerCase()))) continue;
        // "newly created thread", "thread finishes": a piece of a sentence, not an idea
        if (w.length > 1 && (/^(?:created|started|finished|called|given|passed|executed|multiple|newly|declared|loaded)$/i.test(w[0]) || /^(?:finish(?:es)?|waits?|begins?|executes?|fails?|loads?|displays?|creates?)$/i.test(w[w.length - 1]))) continue;
        const key = [...stems(p)].join(' ');
        const e = seen.get(key) || { text: p, topic: t.id, n: 0, topics: new Set() };
        e.n++;
        e.topics.add(t.id);
        // the plainest way it is written: not the capital that starts a sentence
        if (/^\p{Ll}/u.test(p)) e.text = p;
        seen.set(key, e);
      }
    }
  }
  for (const e of seen.values()) if (e.n + e.topics.size + (e.text.includes(' ') ? 1 : 0) >= 4 && !/(?:able|ible|ful|ous|ive|al|ic|less|ed|er|est)$/.test(e.text)) put(e.text, e.topic, 2);
  // "hash table", not "Hash Table", when the notes write it small in a sentence
  const said = topics.flatMap((t) => [...t.facts, ...t.terms.map((x) => x.def), t.body]).join('\n');
  const count = (t) => (said.match(new RegExp('[\\p{Ll},] ' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}])', 'gu')) || []).length;
  for (const c of all.values()) {
    const small = c.text.toLowerCase();
    if (small === c.text) continue;
    const big = count(c.text);
    if (count(small) > big) c.text = small;
    // a title's capitals: "Comparison-based Sorting" where the notes say "sorting"
    else if (!big && c.weight === 2) c.text = c.text.split(' ').map((w, i) => (i && /^\p{Lu}\p{Ll}+$/u.test(w) && count(w.toLowerCase()) > count(w) ? w.toLowerCase() : w)).join(' ');
  }
  // singular and plural, so a wrong choice can match the right one
  for (const c of all.values()) c.forms = [...new Set([c.text, ...(/[^sui]s$/.test(c.text) && c.text.length > 4 ? [c.text.replace(/(?:(ies)|(ses|xes|ches|shes)|(?<=[tdr])(ices)|s)$/, (m, y, es, ix) => (y ? 'y' : ix ? (/tices$/.test(c.text) ? 'ex' : 'ix') : es ? es.slice(0, -2) : ''))] : /(?:vert|ind|vort)ex$|(?:matr|append)ix$/.test(c.text) ? [c.text.replace(/[ei]x$/, 'ices')] : /^\p{Ll}[\p{L}\s-]+(?:ss|x|ch|sh)$/u.test(c.text) && c.weight >= 2 && !/ness$/.test(c.text) ? [c.text + 'es'] : /^\p{Ll}[\p{L}\s-]+[^sy]$/u.test(c.text) && !/(?:ing|ism|ion of .*|ance|ity|ation|ution|data|ness|ware)$/.test(c.text) && c.weight >= 2 ? [c.text + 's'] : [])])];
  return [...all.values()];
}

// ------------------------------------------------------------- lists, tables

// "Types of trees:" followed by three or more short bullets. `ask` is the line
// that leads the list, exactly as the notes say it.
export function listsOf(topic) {
  const out = [];
  let lead = '';
  let sub = '';
  let off = NOT_LESSON.test(topic.title);
  let items = [];
  const flush = () => {
    if (lead && items.length >= 3 && items.length <= 12 && !off) {
      const names = items.map((x) => x.replace(/^(.{2,50}?)\s*(?::|\s[–—-]\s).*$/, '$1').replace(/[.;,]$/, '').trim());
      const short = names.filter((x) => x && words(x).length <= 9 && !/[?=]/.test(x) && !DANGLING.test(x) && !BROKEN.test(x));
      if (/\b(?:to|be|is|are|can|by|of|for|used|and|or)\W*$/i.test(lead)) return; // "Can still be used to:" is half a sentence
      if (short.length === names.length && new Set(names.map((x) => x.toLowerCase())).size === names.length) out.push({ ask: lead, items: names, topic: topic.id });
    }
    items = [];
  };
  let code = false;
  for (const raw of String(topic.body).split('\n')) {
    const line = raw.trim();
    if (line.startsWith('```')) { flush(); code = !code; lead = ''; continue; }
    if (code || !line) continue;
    const head = line.match(/^#{1,6}\s+(.*)$/);
    if (head) { flush(); sub = head[1]; off = NOT_LESSON.test(sub); lead = ''; continue; }
    const li = line.match(/^[-*•]\s+(.*)$/);
    if (li) {
      if (/:$/.test(li[1])) { flush(); lead = goodLead(li[1]); } else items.push(li[1]);
      continue;
    }
    flush();
    lead = goodLead(line);
  }
  flush();
  return out;
}

function goodLead(line) {
  const last = line.split(/(?<=[.!?])\s+(?=\p{Lu})/u).pop();
  if (!/:$/.test(last)) return '';
  const s = last.replace(/\s*:$/, '');
  if (words(s).length < 2 || words(s).length > 18 || isObjective(s) || isCommand(s) || TO_READER.test(s) || /^(?:examples?|e\.g|note|where|given|input|output|solution|answers?|step|let|if|since|example \d+)\b/i.test(s) || /[=<>{}]/.test(s) || !balanced(s)) return '';
  return cap(s.replace(/^(?:the following (?:are|is)|here are|these are|below are)\s+/i, ''));
}

// A table with a name in every first cell and a heading over every column.
export function tablesOf(topic) {
  const out = [];
  let rows = [];
  const flush = () => {
    const [head, ...rest] = rows;
    rows = [];
    if (!head || head.length < 2 || rest.length < 2) return;
    if ([head, ...rest].flat().filter((c) => /^\d{1,2}[.)]\s/.test(c)).length >= 3) return; // a numbered list set in columns
    // attributes and methods from a class diagram, or code beside a note
    if ([head, ...rest].flat().filter((c) => /\w\(.*\)|\(\s*\)|[;{}]|\);?$|^import\s|\w\.\w+\.\w|^[A-Z]\w*\.[A-Z_]{3,}/.test(c)).length >= 2) return;
    const wordyCell = (c) => letters(c) >= 3 && words(c).length <= 6 && !/[=?]/.test(c);
    if (!head.every(wordyCell) || new Set(head.map((c) => c.toLowerCase())).size !== head.length) return;
    const body = rest.filter((r) => r.length === head.length && r.every((c) => c));
    const names = body.map((r) => r[0].toLowerCase());
    if (body.length < 2 || body.length !== rest.length || new Set(names).size !== names.length || !body.every((r) => wordyCell(r[0]))) return;
    out.push({ head, rows: body, topic: topic.id });
  };
  for (const raw of String(topic.body).split('\n')) {
    const line = raw.trim();
    if (line.startsWith('|')) {
      const cells = line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
      if (!cells.every((c) => /^:?-+:?$/.test(c))) rows.push(cells);
    } else flush();
  }
  flush();
  return out;
}

// ------------------------------------------------------------- opposites

// Swapping one of these turns a true sentence into a believable false one.
const PAIRS = `increases/decreases increase/decrease increasing/decreasing increased/decreased maximum/minimum largest/smallest larger/smaller greater/less higher/lower highest/lowest fastest/slowest faster/slower longest/shortest longer/shorter
always/never before/after first/last best-case/worst-case best/worst ascending/descending parent/child superclass/subclass superclasses/subclasses public/private internal/external
positive/negative row/column rows/columns horizontal/vertical integer/fractional numerator/denominator dependent/independent symmetric/asymmetric linear/nonlinear
push/pop enqueue/dequeue insertion/deletion insert/delete front/rear left/right top/bottom upper/lower shortest/longest static/dynamic mutable/immutable directed/undirected
ancestor/descendant singly/doubly synchronous/asynchronous sequential/combinational analog/digital serial/parallel hardware/software volatile/non-volatile compiled/interpreted
north/south east/west northern/southern acidic/basic absorbs/releases absorb/release gains/loses gain/lose expands/contracts hot/cold warm/cool supply/demand surplus/shortage inflation/deflation assets/liabilities debit/credit
export/import exports/imports win/lose accept/reject accepts/rejects majority/minority direct/indirect active/passive voluntary/involuntary inhale/exhale artery/vein arteries/veins sensory/motor
more/fewer easier/harder stronger/weaker heavier/lighter thicker/thinner deeper/shallower primary/secondary even/odd rational/irrational convergent/divergent converges/diverges primed/unprimed same/different`.split(/\s+/).map((p) => p.split('/'));
const OPPOSITE = new Map(PAIRS.flatMap(([a, b]) => [[a, b], [b, a]]));
const NOT_BEFORE = { more: /\bor\s$/i, easier: /\bto\s$/i, less: /\b(?:or|no)\s$/i, last: /\bat\s$/i, first: /\bat\s$|-$/i, left: /\b(?:is|are|be)\s$/i, right: /\b(?:in the|is|the)\s$/i, same: /$/, best: /\bat\s$/i };

// Facts that differ from another fact by one opposite word only.
export function oneOpposite(facts) {
  const seen = new Map();
  const out = new Set();
  for (const f of facts) {
    const w = f.toLowerCase().match(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu) || [];
    const key = w.map((x) => (x === 'least' ? 'most' : OPPOSITE.has(x) ? [x, OPPOSITE.get(x)].sort()[0] : x)).join(' ');
    for (const o of seen.get(key) || []) if (o.w.filter((x, i) => x !== w[i]).length === 1) { out.add(f); out.add(o.f); }
    seen.set(key, [...(seen.get(key) || []), { f, w }]);
  }
  return out;
}

// One word changed to its opposite: { text, changed, to } or null.
export function flipped(fact, rng) {
  const hits = [];
  for (const m of fact.matchAll(/[\p{L}]+(?:-[\p{L}]+)*/gu)) {
    const w = m[0].toLowerCase();
    if (w === 'same' || w === 'different' || !OPPOSITE.has(w)) continue;
    const to = OPPOSITE.get(w);
    // "basic" is only the opposite of "acidic" in chemistry; "the given digital circuit" is a detail, not the point
    if (w === 'basic' && !/\b(?:acids?|pH|alkali\w*|solutions?|litmus)\b/i.test(fact) || /\bgiven\s$/i.test(fact.slice(0, m.index))) continue;
    // "converts a key to an integer": a fractional is no thing
    if (/^(?:integer|fractional)$/.test(w) && !/^\s+(?:parts?|portions?|values?|numbers?|bits?|digits?)\b/i.test(fact.slice(m.index + w.length))) continue;
    // both words there ("from left to right"): one swap would make nonsense
    if (new RegExp('\\b' + to + '\\b', 'i').test(fact) || NOT_BEFORE[w]?.test(fact.slice(0, m.index))) continue;
    // "a subclass is derived from one superclass": swapped, both halves name the same thing
    if ((fact.toLowerCase().match(/[\p{L}]+(?:-[\p{L}]+)*/gu) || []).some((x) => stem(x) === stem(to))) continue;
    // "the superclass's members": the same is often true of the other one
    if (fact.toLowerCase().split(w).length > 2 || /^[’']s/.test(fact.slice(m.index + w.length))) continue;
    if (w === 'less' && !/^\s*than\b/.test(fact.slice(m.index + 4)) || w === 'greater' && !/^\s*than\b/.test(fact.slice(m.index + 7)) || w === 'more' && !/^\s+\p{L}+s\b/u.test(fact.slice(m.index + 4)) || w === 'even' && !/^\s+(?:number|integer|function|parity)/.test(fact.slice(m.index + 4))) continue;
    hits.push({ i: m.index, w: m[0], to: /^\p{Lu}/u.test(m[0]) ? cap(to) : to });
  }
  for (const [re, to] of [[/\bat most\b/i, 'at least'], [/\bat least\b/i, 'at most'], [/\bcannot\b/, 'can'], [/\bis not\b/, 'is'], [/\bare not\b/, 'are'], [/\bwithout\b(?! \w+ing\b)/, 'with']]) {
    const m = fact.match(re);
    if (m && !/\bonly|\bbut\b|nearly/i.test(fact)) hits.push({ i: m.index, w: m[0], to });
  }
  const not = fact.match(/\bdoes not (\p{Ll}{2,})/u);
  if (not) hits.push({ i: not.index, w: not[0], to: not[1] === 'have' ? 'has' : not[1].replace(/([^aeiou])y$/, '$1ie').replace(/(s|x|ch|sh|o)$/, '$1e') + 's' });
  // changing the condition of "If ..., ..." rarely makes it false
  for (let k = hits.length - 1; k >= 0; k--) if (/^(?:insertion|selection)$/i.test(hits[k].w) && /^\s+sort/i.test(fact.slice(hits[k].i + hits[k].w.length))) hits.splice(k, 1);
  const cond = /^(?:if|when|for|unless|once|while)\b/i.test(fact) ? fact.indexOf(',') : -1;
  for (let k = hits.length - 1; k >= 0; k--) if (hits[k].i < cond) hits.splice(k, 1);
  if (!hits.length) return null;
  const h = hits[Math.floor(rng() * hits.length)];
  const head = fact.slice(0, h.i).replace(/\b(a)n?(\s)$/i, (m, x, sp) => (/^[aeiou]/i.test(h.to) ? x + 'n' : x) + sp); // "an undirected", "a directed"
  return { text: head + h.to + fact.slice(h.i + h.w.length), changed: h.w, to: h.to };
}

// ------------------------------------------------------------- lost letters

const COMMON = new Set('time times section sections function functions operation operations algorithm iteration iterations notation instruction instructions computing execution running proportional addition multiplication definition condition conditions solution solutions action actions position positions attribute attributes property properties identity distributive associative commutative inverse matter matters better letter written write getting setting putting button bottom little pattern patterns after often left shift soft software different attempt attempts still until utility active activity native positive negative creative statement statements static partial particular article multiple partition partitions identify identifier typically practical initial situation relation relations evaluating affecting affect affects time-consuming mathematical notations asymptotic existing estimate estimated total entity entities scientist scientists mentioned pattern multiply multiplied'.split(' '));
const LIGATURES = ['ti', 'tt', 'ft', 'tti', 'ffi', 'fi', 'fl', 'ff'];

// Some PDFs have a font with no letter behind "ti", "tt" or "ft". Each gap is
// filled with the letters that make a known word, else "ti", by far the most common.
export function mendLetters(lines) {
  if (!lines.some((l) => l.text.includes('\u0000'))) return;
  const known = new Set(COMMON);
  for (const l of lines) for (const w of l.text.toLowerCase().match(/[\p{L}\u0000]+/gu) || []) if (!w.includes('\u0000')) known.add(w);
  const mend = (word) => {
    const gaps = word.split('\u0000').length - 1;
    if (gaps === 1) for (const k of LIGATURES) if (known.has(word.toLowerCase().replace('\u0000', k))) return word.replace('\u0000', k);
    return word.replace(/\u0000/g, 'ti');
  };
  for (const l of lines) if (l.text.includes('\u0000')) l.text = l.text.replace(/[\p{L}\u0000]*\u0000[\p{L}\u0000]*/gu, mend);
}
