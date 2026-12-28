// Java and object-oriented programming: small programs made up on the spot, and
// what they really do. Every answer comes from the rules coded below, which were
// checked against a real Java compiler (docs/ENGINE.md, "Solving").
//
// An ask gives problems like the ones in skills.js. `code` is the program the
// question is about, shown as code under the prompt.
const int = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
const pick = (rng, a) => a[Math.floor(rng() * a.length)];
const an = (x) => (/^[AEIOU]/.test(x) ? 'an ' : 'a ') + x;
const An = (x) => an(x).replace(/^a/, 'A');
const mix = (rng, a) => { const o = [...a]; for (let i = o.length - 1; i > 0; i--) { const j = int(rng, 0, i); [o[i], o[j]] = [o[j], o[i]]; } return o; };

function mc(prompt, code, right, wrong, why) {
  const text = String(right);
  const out = [...new Set(wrong.map(String))].filter((w) => w !== text);
  return out.length < 2 ? null : { type: 'mc', prompt, code, right: text, wrong: out.slice(0, 4), why };
}
const typed = (prompt, code, answer, why) => ({ type: 'id', prompt, code, answer: [answer].flat().map(String), why });

// top <- mid <- low, and other: a second child of top. face: what mid implements.
// A subclass is always a kind of its superclass, so the programs make sense.
const WORLDS = [
  { top: 'Animal', mid: 'Dog', low: 'Puppy', other: 'Cat', face: 'Trainable', act: 'speak', own: 'fetch', v: 'pet' },
  { top: 'Vehicle', mid: 'Car', low: 'Taxi', other: 'Boat', face: 'Rentable', act: 'move', own: 'park', v: 'ride' },
  { top: 'Employee', mid: 'Manager', low: 'Director', other: 'Clerk', face: 'Bookable', act: 'work', own: 'approve', v: 'staff' },
  { top: 'Shape', mid: 'Polygon', low: 'Square', other: 'Circle', face: 'Drawable', act: 'show', own: 'countSides', v: 'figure' },
  { top: 'Account', mid: 'Savings', low: 'KidSavings', other: 'Checking', face: 'Printable', act: 'report', own: 'addInterest', v: 'acct' },
];
const PARENT = { mid: 'top', low: 'mid', other: 'top', top: '' };
const line = (w, k) => { const out = []; for (; k; k = PARENT[k]) out.push(k); return out; };
export const isA = (w, k, t) => (t === 'face' ? line(w, k).includes('mid') : line(w, k).includes(t));

const RUNS = 'It compiles and runs';
const NOPE = 'It does not compile';
const CASTS = 'It compiles, but throws a ClassCastException';

// `static type`, object made, type cast to -> what happens
export function castResult(w, stat, made, to) {
  if (!isA(w, made, stat)) return NOPE;
  const linked = isA(w, stat, to) || to === 'face' || stat === 'face' || isA(w, to, stat);
  if (!linked) return NOPE;
  return isA(w, made, to) ? RUNS : CASTS;
}

const heads = (w, face = true) => [`class ${w.top} { }`, face ? `interface ${w.face} { }` : '', `class ${w.mid} extends ${w.top}${face ? ` implements ${w.face}` : ''} { }`, `class ${w.low} extends ${w.mid} { }`, `class ${w.other} extends ${w.top} { }`].filter(Boolean).join('\n');

export const castAsk = (rng) => {
  const w = pick(rng, WORLDS);
  const out = [];
  const want = pick(rng, [RUNS, CASTS, CASTS, NOPE]);
  let c;
  do c = { stat: pick(rng, ['top', 'top', 'mid', 'other']), made: pick(rng, ['top', 'mid', 'low', 'other']), to: pick(rng, ['mid', 'low', 'other', 'face']) }; while (!isA(w, c.made, c.stat) || castResult(w, c.stat, c.made, c.to) !== want);
  const T = w[c.to];
  const M = w[c.made];
  const why = want === RUNS ? c.made === c.to ? `The object really is ${an(M)}, so the cast is safe.` : `The object is ${an(M)}, and ${an(M)} is ${an(T)}, so the cast is safe.`
    : want === CASTS ? `The compiler allows it, because ${an(w[c.stat])} variable could hold ${an(T)}. At run time the object is ${an(M)}, which is not ${an(T)}.`
      : `The compiler only knows that ${w.v} is ${an(w[c.stat])}. No object can be both ${an(w[c.stat])} and ${an(T)}, so it refuses the cast.`;
  out.push(mc('What happens when this runs?', `${heads(w)}\n\n${w[c.stat]} ${w.v} = new ${M}();\n${T} x = (${T}) ${w.v};`, want, [RUNS, CASTS, NOPE, 'It runs, and x is null'], why));

  const w2 = pick(rng, WORLDS);
  const made = pick(rng, ['mid', 'low', 'other']);
  const kinds = ['top', 'mid', 'low', 'other', 'face'];
  const yes = kinds.filter((k) => isA(w2, made, k)).map((k) => w2[k]);
  const no = kinds.filter((k) => !isA(w2, made, k)).map((k) => w2[k]);
  const test = pick(rng, kinds.filter((k) => k !== 'top'));
  const is = isA(w2, made, test);
  out.push(typed('What does this print: true or false?', `${heads(w2)}\n\n${w2.top} ${w2.v} = new ${w2[made]}();\nSystem.out.println(${w2.v} instanceof ${w2[test]});`, is, `instanceof looks at the object, ${an(w2[made])}. ${An(w2[made])} is also: ${yes.filter((x) => x !== w2[made]).join(', ')}. It is not: ${no.join(', ')}.`));

  const n = int(rng, 2, 9);
  const d = pick(rng, [2, 4]);
  const top = n * d + int(rng, 1, d - 1);
  const f = (x) => (Number.isInteger(x) ? x + '.0' : String(x));
  const [expr, val, note] = pick(rng, [
    [`${top} / ${d}`, f(Math.floor(top / d)), 'Both numbers are int, so the division drops the decimals first. Then the result is widened to double.'],
    [`(double) ${top} / ${d}`, f(top / d), `The cast makes ${top} a double before dividing, so nothing is lost.`],
    [`(double) (${top} / ${d})`, f(Math.floor(top / d)), 'The part in parentheses is an int division, so the decimals are gone before the cast.'],
  ]);
  out.push(mc('What does this print?', `double x = ${expr};\nSystem.out.println(x);`, val, [f(top / d), f(Math.floor(top / d)), String(Math.floor(top / d)), f(Math.ceil(top / d))], note));

  const order = ['byte', 'short', 'int', 'long', 'float', 'double'];
  const a = int(rng, 1, 4);
  const good = `${order[a - 1]} a = 5;  ${order[a]} b = a;`;
  const bad = (i, j) => `${order[i]} a = 5;  ${order[j]} b = a;`;
  const b = int(rng, 1, 5);
  out.push(mc('Which line needs a cast to compile?', '', bad(b, b - 1), [good, bad(0, 3), bad(2, 5), bad(1, 2)].filter((x) => x !== bad(b, b - 1)), `Going to a wider type (${order.join(' → ')}) is automatic. ${order[b]} to ${order[b - 1]} is narrowing, so you must write the cast yourself.`));
  return out;
};

// which class's version of a method runs: the object's class, or its nearest parent that has one
export const versionOf = (w, made, has) => line(w, made).find((k) => has.includes(k));

export const overrideAsk = (rng) => {
  const w = pick(rng, WORLDS);
  const has = pick(rng, [['top', 'mid'], ['top', 'mid', 'low'], ['top', 'mid', 'other'], ['top', 'low']]);
  const made = pick(rng, ['mid', 'low', 'other']);
  const cls = (k) => `class ${w[k]}${PARENT[k] ? ' extends ' + w[PARENT[k]] : ''} {${has.includes(k) ? `\n  void ${w.act}() { System.out.println("${w[k]}"); }\n` : ' '}}`;
  const run = versionOf(w, made, has);
  const code = ['top', 'mid', 'low', 'other'].map(cls).join('\n');
  const out = [mc('What does this print?', `${code}\n\n${w.top} ${w.v} = new ${w[made]}();\n${w.v}.${w.act}();`, w[run], ['top', 'mid', 'low', 'other'].map((k) => w[k]).concat('Nothing, it does not compile'),
    `Java looks at the object, not at the type of the variable. The object is ${an(w[made])}${run === made ? ', and it has its own version' : `, which has no version of its own, so it uses the one from ${w[run]}`}.`)];

  const w2 = pick(rng, WORLDS);
  const stat = pick(rng, ['top', 'top', 'mid']);
  const ok = stat === 'mid';
  out.push(mc('What happens?', `class ${w2.top} { }\nclass ${w2.mid} extends ${w2.top} {\n  void ${w2.own}() { System.out.println("done"); }\n}\n\n${w2[stat]} ${w2.v} = new ${w2.mid}();\n${w2.v}.${w2.own}();`, ok ? 'It prints done' : 'It does not compile', ['It prints done', 'It does not compile', 'It throws a ClassCastException', 'It prints nothing'],
    ok ? `The variable's type is ${w2.mid}, which has ${w2.own}().` : `The compiler checks the variable's type. ${w2.top} has no ${w2.own}(), even though the object does. Cast first: ((${w2.mid}) ${w2.v}).${w2.own}().`));

  const levels = ['private', '(no modifier)', 'protected', 'public'];
  const p = int(rng, 1, 3);
  const c = int(rng, 0, 3);
  const sig = (i) => (levels[i] === '(no modifier)' ? '' : levels[i] + ' ') + `void ${w2.act}()`;
  out.push(mc('Does this compile?', `class ${w2.top} {\n  ${sig(p)} { }\n}\nclass ${w2.mid} extends ${w2.top} {\n  @Override\n  ${sig(c)} { }\n}`, c >= p ? 'Yes' : 'No, the new version is less visible than the old one', ['Yes', 'No, the new version is less visible than the old one', 'No, an override must have exactly the same modifier', 'Yes, but it is an overload and not an override'].filter((x) => c === p || x !== 'x'),
    `An override may keep or widen access, never narrow it (private < no modifier < protected < public). Here: ${levels[p]} to ${levels[c]}.`));

  const [sub, right, note] = pick(rng, [
    [`void ${w.act}(int times) { }`, 'Overloading', 'The parameter list is different, so it is a second method with the same name.'],
    [`void ${w.act}(String text) { }`, 'Overloading', 'The parameter list is different, so it is a second method with the same name.'],
    [`void ${w.act}() { }`, 'Overriding', 'Same name and same parameters as in the superclass, so it replaces the inherited version.'],
  ]);
  out.push(mc(`What is ${w.act} in ${w.other} an example of?`, `class ${w.top} {\n  void ${w.act}() { }\n}\nclass ${w.other} extends ${w.top} {\n  ${sub}\n}`, right, ['Overloading', 'Overriding', 'An error, the name is already taken', 'Casting'], note));
  return out;
};

export const superAsk = (rng) => {
  const w = pick(rng, WORLDS);
  const ks = ['top', 'mid', 'low'];
  const made = pick(rng, ['mid', 'low', 'low']);
  const order = line(w, made).reverse().map((k) => w[k]);
  const code = ks.map((k) => `class ${w[k]}${PARENT[k] ? ' extends ' + w[PARENT[k]] : ''} {\n  ${w[k]}() { System.out.print("${w[k]} "); }\n}`).join('\n') + `\n\nnew ${w[made]}();`;
  const out = [mc('What does this print?', code, order.join(' '), [[...order].reverse().join(' '), w[made], w.top, ks.map((k) => w[k]).join(' ')], 'Each constructor first calls super(), even when you do not write it. So the topmost class finishes first.')];
  const word = pick(rng, ['bonus', 'extra', 'more']);
  const first = rng() < 0.5;
  const parts = first ? ['base', word] : [word, 'base'];
  out.push(mc('What does this print?', `class ${w.top} {\n  void ${w.act}() { System.out.print("base "); }\n}\nclass ${w.mid} extends ${w.top} {\n  void ${w.act}() {\n    ${first ? `super.${w.act}();\n    System.out.print("${word} ");` : `System.out.print("${word} ");\n    super.${w.act}();`}\n  }\n}\n\n${w.top} ${w.v} = new ${w.mid}();\n${w.v}.${w.act}();`, parts.join(' '), [[...parts].reverse().join(' '), 'base', word], `The version of ${w.mid} runs. super.${w.act}() calls the version of ${w.top} at that point.`));
  const need = rng() < 0.6;
  out.push(mc('Does this compile?', `class ${w.top} {\n  String name;\n  ${w.top}(String name) { this.name = name; }\n}\nclass ${w.mid} extends ${w.top} {\n  ${w.mid}(String name) { ${need ? '' : 'super(name); '}}\n}`, need ? `No, ${w.mid} must call super(name)` : 'Yes', ['Yes', `No, ${w.mid} must call super(name)`, `No, ${w.mid} cannot have a constructor`, 'No, name must be public'],
    need ? `Without a super call, Java inserts super(). ${w.top} has no constructor without parameters, so that fails.` : `${w.top} only has a constructor with a String, and ${w.mid} calls it in its first line.`));
  return out;
};

export const abstractAsk = (rng) => {
  const w = pick(rng, WORLDS);
  const base = `abstract class ${w.top} {\n  abstract void ${w.act}();\n}\n`;
  const full = `class ${w.mid} extends ${w.top} {\n  void ${w.act}() { }\n}`;
  const [code, right, why] = pick(rng, [
    [`${base}${full}\n\n${w.top} x = new ${w.top}();`, `No, ${w.top} is abstract`, 'An abstract class cannot be instantiated, not even when it has a finished subclass.'],
    [`${base}${full}\n\n${w.top} x = new ${w.mid}();`, 'Yes', `The object is ${an(w.mid)}, which is not abstract. The variable may have the abstract type.`],
    [`${base}class ${w.mid} extends ${w.top} { }`, `No, ${w.mid} must define ${w.act}() or be abstract`, 'The first class that is not abstract has to finish every abstract method it inherits.'],
    [`${base}abstract class ${w.mid} extends ${w.top} { }`, 'Yes', 'An abstract subclass may leave abstract methods unfinished.'],
  ]);
  const answers = ['Yes', `No, ${w.top} is abstract`, `No, ${w.mid} must define ${w.act}() or be abstract`, `No, ${w.top} needs a method with a body`];
  const [code2, right2, why2] = pick(rng, [
    [`final class ${w.top} { }\nclass ${w.mid} extends ${w.top} { }`, `No, ${w.top} is final`, 'A final class cannot have subclasses.'],
    [`class ${w.top} {\n  final void ${w.act}() { }\n}\nclass ${w.mid} extends ${w.top} {\n  void ${w.act}() { }\n}`, `No, ${w.act}() is final`, 'A final method can be inherited, but not overridden.'],
    [`class ${w.top} {\n  final void ${w.act}() { }\n}\nclass ${w.mid} extends ${w.top} { }\n\nnew ${w.mid}().${w.act}();`, 'Yes', 'A final method is still inherited. It just cannot be overridden.'],
    [`class ${w.top} { }\nfinal class ${w.mid} extends ${w.top} { }`, 'Yes', 'A final class may have a superclass. It only cannot have subclasses.'],
  ]);
  return [
    mc('Does this compile?', code, right, answers, why),
    mc('Does this compile?', code2, right2, ['Yes', `No, ${w.top} is final`, `No, ${w.act}() is final`, 'No, final only works on variables'], why2),
  ];
};

export const interfaceAsk = (rng) => {
  const w = pick(rng, WORLDS);
  const face = `interface ${w.face} {\n  void ${w.own}();\n}\n`;
  const [code, right, why] = pick(rng, [
    [`${face}class ${w.mid} implements ${w.face} {\n  void ${w.own}() { }\n}`, `No, ${w.own}() must be public`, 'Methods of an interface are public, and an override cannot be less visible.'],
    [`${face}class ${w.mid} implements ${w.face} {\n  public void ${w.own}() { }\n}`, 'Yes', 'It gives a public body to every method of the interface.'],
    [`${face}class ${w.mid} implements ${w.face} { }`, `No, ${w.own}() has no body`, 'A class that is not abstract must define every method of its interfaces.'],
    [`${face}\n${w.face} x = new ${w.face}();`, 'No, an interface cannot be instantiated', 'You need an object of a class that implements it.'],
  ]);
  const [two, ok, note] = pick(rng, [
    [`class ${w.low} extends ${w.mid}, ${w.other} { }`, false, 'A class can extend only one class.'],
    [`class ${w.low} extends ${w.mid} implements ${w.face}, Runnable { }`, true, 'One superclass, any number of interfaces, and extends comes first.'],
    [`interface ${w.face} extends Runnable, Comparable { }`, true, 'An interface can extend several interfaces.'],
    [`class ${w.low} implements ${w.face} extends ${w.mid} { }`, false, 'extends has to come before implements.'],
  ]);
  const head = 'Assume every type named here exists and all needed methods are there.';
  return [
    mc('Does this compile?', code, right, ['Yes', `No, ${w.own}() must be public`, `No, ${w.own}() has no body`, 'No, an interface cannot be instantiated'], why),
    { type: 'tf', prompt: `This is a valid way to declare a type. ${head}`, code: two, answer: ok, why: note },
  ];
};

export const listAsk = (rng) => {
  const names = mix(rng, ['Ana', 'Ben', 'Cai', 'Dee', 'Eli', 'Fay']);
  const list = names.slice(0, 3);
  const code = ['ArrayList<String> list = new ArrayList<>();', ...list.map((n) => `list.add("${n}");`)];
  const at = int(rng, 0, 2);
  code.push(`list.add(${at}, "${names[3]}");`);
  list.splice(at, 0, names[3]);
  const before = [...list];
  const gone = int(rng, 0, 3);
  code.push(`list.remove(${gone});`);
  list.splice(gone, 1);
  const text = (a) => '[' + a.join(', ') + ']';
  const out = [mc('What does this print?', [...code, 'System.out.println(list);'].join('\n'), text(list), [text(before.filter((_, i) => i !== gone - 1)), text([...names.slice(0, 3), names[3]].filter((_, i) => i !== gone)), text(before), text(before.filter((_, i) => i !== gone + 1))], `Counting starts at 0. After add(${at}, …) the list is ${text(before)}. remove(${gone}) takes out ${before[gone]} and the rest moves up.`)];

  const keys = mix(rng, [101, 102, 103, 104]);
  const map = new Map();
  const steps = [[keys[0], names[0]], [keys[1], names[1]], [keys[0], names[2]], ...(rng() < 0.5 ? [[keys[2], names[3]]] : [])];
  for (const [k, v] of steps) map.set(k, v);
  const mcode = ['HashMap<Integer, String> map = new HashMap<>();', ...steps.map(([k, v]) => `map.put(${k}, "${v}");`)].join('\n');
  const ask = pick(rng, [keys[0], keys[0], keys[1], keys[3]]);
  out.push(mc('What does this print?', `${mcode}\nSystem.out.println(map.get(${ask}));`, map.get(ask) ?? 'null', ['null', ...names.slice(0, 4)], map.has(ask) ? (ask === keys[0] ? `put with a key that is already there replaces the value, so ${names[0]} is gone.` : `The value stored under ${ask} is ${map.get(ask)}.`) : `There is no key ${ask}, and get then gives null. It does not throw an error.`));
  out.push(typed('What does this print?', `${mcode}\nSystem.out.println(map.size());`, map.size, `${steps.length} puts, but the key ${keys[0]} is used twice and a map keeps one value per key: ${map.size} entries.`));
  const [decl, good, note] = pick(rng, [
    ['ArrayList<int> list = new ArrayList<>();', false, 'Type parameters must be classes. Use the wrapper class Integer.'],
    ['ArrayList<Integer> list = new ArrayList<>();\nlist.add(5);', true, 'The int 5 is wrapped into an Integer automatically.'],
    ['ArrayList<String> list = new ArrayList<>();\nlist.add(5);', false, 'The list only takes String, and the compiler checks it. That is the point of generics.'],
  ]);
  out.push({ type: 'tf', prompt: 'This code compiles.', code: decl, answer: good, why: note });
  return out;
};

export const threadAsk = (rng) => {
  const n = int(rng, 2, 4);
  const m = int(rng, 1, 2);
  const job = 'class Job extends Thread {\n  public void run() { System.out.println("hi"); }\n}\n\n';
  const mixed = mix(rng, [...Array(n).fill('start'), ...Array(m).fill('run')]);
  const calls = mixed.map((c) => `new Job().${c}();`).join('\n');
  const ms = pick(rng, [250, 500, 1500, 2000, 3000]);
  const by = int(rng, 2, 5);
  const [code, right, why] = pick(rng, [
    ['Job t = new Job();\nt.start();\nt.start();', 'It throws an IllegalThreadStateException', 'A thread can be started only once, even after it has finished.'],
    ['Job t = new Job();\nt.run();\nt.run();', 'It prints hi twice, all in the main thread', 'Calling run() yourself is an ordinary method call. No new thread begins.'],
    ['Job t = new Job();\nt.start();', 'It prints hi in a new thread', 'start() makes the new thread, and that thread calls run().'],
  ]);
  const [first, second] = mix(rng, ['A', 'B']);
  return [
    typed('How many new threads does this start (not counting main)?', job + calls, n, `Only start() makes a new thread: ${n} times here. run() called directly stays in the main thread.`),
    mc('What happens?', job + code, right, ['It throws an IllegalThreadStateException', 'It prints hi twice, all in the main thread', 'It prints hi in a new thread', 'It does not compile'], why),
    typed(`A thread runs this. About how many seconds does it sleep in total?`, `for (int i = 0; i < ${by}; i++) {\n  Thread.sleep(${ms});\n}`, (ms * by) / 1000, `sleep takes milliseconds: ${by} × ${ms} = ${ms * by} ms.`),
    mc('What can this print? Only main and these two threads run.', `Thread a = new Thread(() -> System.out.print("A"));\nThread b = new Thread(() -> System.out.print("B"));\n${first.toLowerCase()}.start();\n${first.toLowerCase()}.join();\n${second.toLowerCase()}.start();`, `Always ${first}${second}`, [`Always ${second}${first}`, 'AB or BA, it can change each run', `Only ${first}`], `join() makes main wait until ${first.toLowerCase()} has finished. Only then does ${second.toLowerCase()} start.`),
    mc('What can this print? Only main and these two threads run.', 'Thread a = new Thread(() -> System.out.print("A"));\nThread b = new Thread(() -> System.out.print("B"));\na.start();\nb.start();', 'AB or BA, it can change each run', ['Always AB', 'Always BA', 'Only A'], 'Once started, the order in which threads get the processor is not fixed.'),
  ];
};

const PLACES = [['in the same class', 0], ['in another class of the same package', 1], ['in a subclass in a different package (on itself)', 2], ['in an unrelated class of a different package', 3]];
const MODS = ['private', 'no modifier', 'protected', 'public'];
export const accessAsk = (rng) => {
  const p = int(rng, 1, 3);
  const [where, need] = PLACES[p];
  const can = MODS.filter((_, i) => i >= need);
  const k = int(rng, 0, 3);
  const [place, needs] = pick(rng, PLACES);
  return [
    mc(`Code ${where} uses an attribute. Which access modifiers allow that?`, '', can.join(', '), [0, 1, 2, 3].map((i) => MODS.slice(i).join(', ')).concat('private, protected'), 'From narrow to wide: private (own class), no modifier (same package), protected (same package and subclasses), public (everywhere).'),
    { type: 'tf', prompt: `An attribute with ${MODS[k] === 'no modifier' ? 'no access modifier' : 'the modifier ' + MODS[k]} can be used ${place}.`, code: '', answer: k >= needs, why: 'private: own class only. No modifier: same package. protected: same package and subclasses. public: everywhere.' },
  ];
};
