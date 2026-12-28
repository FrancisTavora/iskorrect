// Textbook basics of each method in skills.js: what every class teaches, for
// lessons whose slides are too thin to ask from.
//   { t, f, why }       one true statement and a false twin
//   { q, a, no, why }   multiple choice: the answer and wrong choices
// Leave out anything classes disagree on (bubble sort's best case, for example).
const tf = (t, f, why) => ({ t, f, why });
const mc = (q, a, no, why) => ({ q, a, no, why });

export const CORE = {
  heap: [
    tf('In a max-heap, every node is at least as large as its children.', 'In a max-heap, every node is at most as large as its children.', 'The largest value sits at the root of a max-heap.'),
    tf('A heap stored in an array does not need pointers.', 'A heap stored in an array needs a pointer from each node to its children.', 'The tree is filled level by level, so index arithmetic finds the parent and the children.'),
    tf('An array sorted from smallest to largest is a valid min-heap.', 'An array sorted from smallest to largest is a valid max-heap.', 'Every parent comes before its children, so in ascending order it is never larger than them.'),
    tf('In a min-heap, the largest value is always in a leaf.', 'In a min-heap, the largest value is always at the last index.', 'A node with children cannot be the largest (when values differ), but any of the leaves can be.'),
    tf('Two children of the same heap node can be in any order.', 'In a heap, the left child is always smaller than the right child.', 'A heap only orders parents and children. Left smaller than right is a binary search tree idea.'),
    mc('How long does inserting into a heap with n nodes take in the worst case?', 'O(log n)', ['O(1)', 'O(n)', 'O(n log n)'], 'The new key can climb from a leaf to the root, and the height is about log n.'),
    mc('How long does building a heap bottom-up from n values take?', 'O(n)', ['O(n log n)', 'O(log n)', 'O(n²)'], 'Most nodes are near the bottom and move very little, so the total work is linear.'),
    mc('What does a binary heap implement well?', 'A priority queue', ['A dictionary with fast search', 'A first-in, first-out queue', 'A hash table'], 'Insert and remove-the-best both take O(log n).'),
  ],
  hash: [
    tf('Two different keys can have the same hash value.', 'A good hash function never gives two different keys the same value.', 'There are more possible keys than slots, so collisions cannot be ruled out.'),
    tf('A hash function must give the same slot every time for the same key.', 'A hash function may give a different slot each time for the same key.', 'Otherwise you could not find the key again.'),
    tf('For the division method, a prime table size not close to a power of 2 is a good choice.', 'For the division method, a power of 2 is the best table size.', 'With m = 2ᵖ only the last p bits of the key matter.'),
    tf('In the worst case, searching a hash table takes O(n) time.', 'Searching a hash table takes O(1) time even in the worst case.', 'All n keys can end up in the same place.'),
    mc('What is a collision in a hash table?', 'Two keys hash to the same slot', ['A key is not in the table', 'The table is full', 'A slot has never been used'], 'A collision is handled by chaining or by open addressing.'),
    mc('What is the main weakness of a direct-address table?', 'It needs a slot for every possible key', ['Searching takes O(n) time', 'Deleting is not possible', 'It has many collisions'], 'Its operations are O(1), but the space grows with the universe of keys.'),
  ],
  'hash-chain': [
    tf('With chaining, the load factor can be more than 1.', 'With chaining, the load factor can never be more than 1.', 'A list can hold any number of keys, so there can be more keys than slots.'),
    tf('With chaining, the average search time grows with the load factor.', 'With chaining, the average search time does not depend on the load factor.', 'The load factor is the average length of a list: Θ(1 + α).'),
    mc('Where are colliding keys kept in chaining?', 'In a list that belongs to the slot', ['In the next free slot of the table', 'In a second hash table', 'They are thrown away'], 'Each slot points to a list of all keys that hash there.'),
  ],
  'hash-open': [
    tf('With open addressing, the load factor is at most 1.', 'With open addressing, the load factor can be more than 1.', 'Every key takes a slot of the table itself.'),
    tf('In open addressing, a deleted slot needs a special mark.', 'In open addressing, a deleted slot can simply be made empty.', 'A search stops at an empty slot, so it would miss keys placed after it.'),
    tf('Keys with the same first slot follow the same path in quadratic probing.', 'Keys with the same first slot follow different paths in quadratic probing.', 'That is secondary clustering. Double hashing avoids it, because the step depends on the key.'),
    mc('Which way of probing suffers most from primary clustering?', 'Linear probing', ['Quadratic probing', 'Double hashing', 'Separate chaining'], 'Long runs of filled slots get longer, because every key that lands in one goes to its end.'),
    mc('In double hashing, which value must the second hash function never give?', '0', ['1', 'The table size minus 1', 'An odd number'], 'With a step of 0 it would try the same slot forever.'),
  ],
  graph: [
    tf('The adjacency matrix of an undirected graph is symmetric.', 'The adjacency matrix of every directed graph is symmetric.', 'In an undirected graph, an edge between u and v is marked in both places.'),
    tf('An adjacency list suits a graph with few edges.', 'An adjacency matrix saves space for a graph with few edges.', 'A list takes Θ(V + E) space. A matrix always takes Θ(V²).'),
    tf('The length of a path is the number of edges in it.', 'The length of a path is the number of vertices in it.', 'A path through k vertices has k − 1 edges.'),
    mc('How much space does an adjacency matrix take?', 'Θ(V²)', ['Θ(V + E)', 'Θ(E)', 'Θ(V log V)'], 'It has one cell for every pair of vertices.'),
    mc('With an adjacency matrix, how long does it take to check if an edge exists?', 'O(1)', ['O(V)', 'O(E)', 'O(V + E)'], 'Look at one cell.'),
  ],
  bfs: [
    tf('Breadth-first search finds paths with the fewest edges.', 'Breadth-first search finds the lightest paths in any weighted graph.', 'It reaches vertices level by level, and it ignores weights.'),
    mc('Which data structure does breadth-first search use?', 'A queue', ['A stack', 'A heap', 'A hash table'], 'First in, first out keeps the levels in order.'),
    mc('How long does breadth-first search take with adjacency lists?', 'O(V + E)', ['O(V²)', 'O(E log V)', 'O(V · E)'], 'Every vertex and every edge is handled a constant number of times.'),
  ],
  dfs: [
    tf('Depth-first search goes back only when the current vertex has no unvisited neighbour.', 'Depth-first search visits all neighbours of a vertex before going deeper.', 'Visiting all neighbours first is breadth-first search.'),
    mc('Which data structure does depth-first search use?', 'A stack (or recursion)', ['A queue', 'A heap', 'A hash table'], 'The most recently found vertex is explored first.'),
  ],
  kruskal: [
    tf('Every spanning tree of a connected graph with V vertices has V − 1 edges.', 'Every spanning tree of a connected graph with V vertices has V edges.', 'One more edge would make a cycle.'),
    tf('A graph can have more than one minimum spanning tree.', 'A graph with equal weights still has only one minimum spanning tree.', 'Equal weights can leave a choice, but the total weight is always the same.'),
    tf('Minimum spanning tree algorithms work with negative weights.', 'Minimum spanning tree algorithms fail when a weight is negative.', 'They only compare weights with each other.'),
    mc("What does Kruskal's algorithm do first?", 'Sort the edges by weight', ['Pick a starting vertex', 'Set all distances to infinity', 'Find a cycle'], 'It then takes edges from the lightest up.'),
    mc("When does Kruskal's algorithm skip an edge?", 'When its two ends are already connected', ['When it is heavier than the last edge', 'When one end is already in the tree', 'When its weight is negative'], 'That edge would close a cycle.'),
  ],
  prim: [
    tf("Prim's algorithm always has one connected tree while it runs.", "Prim's algorithm joins several separate trees while it runs.", "Joining separate trees is Kruskal's way."),
    mc("In Prim's algorithm, what decides which vertex is added next?", 'The lightest edge from the tree to a new vertex', ['The shortest total distance from the start', 'The lightest edge in the whole graph', 'Alphabetical order'], "Total distance from the start is what Dijkstra's algorithm uses."),
  ],
  dijkstra: [
    tf("Dijkstra's algorithm needs weights that are not negative.", "Dijkstra's algorithm works with any negative weights.", 'A finished vertex is never changed, but a negative edge found later could make it closer.'),
    tf("Dijkstra's algorithm works on graphs with cycles.", "Dijkstra's algorithm only works on graphs without cycles.", 'Without negative weights, going around a cycle never makes a path shorter.'),
    mc("In Dijkstra's algorithm, u was just finalized. What is the new candidate for d[v]?", 'd[u] + weight(u, v)', ['weight(u, v)', 'min(d[u], weight(u, v))', 'd[u] × weight(u, v)'], "Using weight(u, v) alone would be Prim's algorithm."),
  ],
  'sort-insertion': [
    tf('Insertion sort is stable.', 'Insertion sort is not stable.', 'It only moves a value past strictly larger ones, so equal values keep their order.'),
    mc('Which input is the best case for insertion sort?', 'A list that is already sorted', ['A list in reverse order', 'A list with random order', 'It takes the same time on every list'], 'Every value stays after one comparison, so it takes O(n).'),
    mc('What is the worst-case running time of insertion sort?', 'O(n²)', ['O(n)', 'O(n log n)', 'O(log n)'], 'In reverse order, every value moves all the way to the front.'),
  ],
  'sort-selection': [
    tf('Selection sort does about the same number of comparisons on every list of the same length.', 'Selection sort stops early when the list is already sorted.', 'It always scans everything that is left to find the smallest.'),
    mc('What is the running time of selection sort on a sorted list?', 'O(n²)', ['O(n)', 'O(n log n)', 'O(1)'], 'It makes the same comparisons no matter what.'),
  ],
  'sort-bubble': [
    tf('Bubble sort swaps only neighbours.', 'Bubble sort swaps values that are far apart.', 'It compares each value with the one next to it.'),
    mc('Sorting from smallest to largest, what is surely true after the first pass of bubble sort?', 'The largest value is at the end', ['The smallest value is at the front', 'The first half is sorted', 'The list is sorted'], 'The largest value wins every comparison and moves all the way.'),
  ],
  'sort-merge': [
    tf('Merge sort takes O(n log n) time even in the worst case.', 'Merge sort takes O(n²) time in the worst case.', 'It always splits in half, and each level takes O(n) time to merge.'),
    tf('The usual merge sort needs an extra array.', 'The usual merge sort sorts in place, without an extra array.', 'Merging two halves needs somewhere to put the result.'),
    mc('Where does merge sort compare values?', 'While merging', ['While splitting', 'Before splitting', 'It never compares'], 'Splitting only cuts the list in half.'),
  ],
  'sort-quick': [
    tf('After a partition, the pivot is in its final place.', 'After a partition, both sides of the pivot are sorted.', 'Smaller values are on one side and larger ones on the other, but each side still has to be sorted.'),
    mc('What is the worst-case running time of quicksort?', 'O(n²)', ['O(n log n)', 'O(n)', 'O(log n)'], 'It happens when every pivot is the smallest or the largest value left.'),
    mc('Quicksort uses the last element as the pivot. Which list is a worst case?', 'A list that is already sorted', ['A list in random order', 'A list whose last value is the median', 'A list with an even length'], 'The pivot is always the largest value, so one side is always empty.'),
  ],
  'sort-heap': [
    tf('Heapsort takes O(n log n) time in the worst case.', 'Heapsort takes O(n²) time in the worst case.', 'It removes n values, and each removal takes O(log n).'),
    tf('Heapsort is not stable.', 'Heapsort is stable.', 'Swapping the root with the last value can change the order of equal values.'),
    mc('Which sort is both in place and O(n log n) in the worst case?', 'Heapsort', ['Merge sort', 'Quicksort', 'Insertion sort'], 'Merge sort needs an extra array, and the worst case of quicksort is O(n²).'),
  ],
  'sort-counting': [
    tf('Counting sort never compares two values with each other.', 'Counting sort is a comparison sort.', 'It uses each value as an index.'),
    tf('Counting sort is a poor choice when the range of values is far larger than the list.', 'Counting sort is a good choice for a few values from a huge range.', 'It takes O(n + k) time and space, so a huge k costs a lot.'),
    mc('Why does counting sort read the input from right to left at the end?', 'To keep it stable', ['To make it faster', 'To save memory', 'To handle negative values'], 'The last of several equal values gets the last of their places.'),
  ],
  'sort-radix': [
    tf('The sort used on each digit in LSD radix sort must be stable.', 'Any sort works for the digits in LSD radix sort, stable or not.', 'Otherwise a later pass would undo the order made by the earlier ones.'),
    mc('With which digit does LSD radix sort start?', 'The least significant digit', ['The most significant digit', 'The largest digit', 'Any digit'], 'LSD means least significant digit first.'),
  ],
  'root-bisection': [
    tf('Bisection always converges when f is continuous and changes sign on the interval.', 'Bisection can diverge even when f is continuous and changes sign on the interval.', 'The root stays inside an interval that keeps getting halved.'),
    tf('Bisection cannot find a root where the curve only touches the x-axis.', 'Bisection finds a root where the curve only touches the x-axis.', 'There is no change of sign there, so there is no bracket.'),
    mc('What happens to the interval in each step of bisection?', 'It becomes half as wide', ['It becomes twice as wide', 'It keeps its width but moves', 'It shrinks by the size of f(x)'], 'That is why the number of steps can be known before you start.'),
  ],
  'root-falsepos': [
    tf('False position needs two starting values with opposite signs of f.', 'False position works from any two starting values.', 'It is a bracketing method, like bisection.'),
    mc('What does false position use to choose the next estimate?', 'Where the line through the two ends crosses the x-axis', ['The middle of the interval', 'The tangent line at one end', 'A parabola through three points'], 'It uses how large f is at both ends, not only the signs.'),
  ],
  'root-fixed': [
    tf("Fixed-point iteration converges near a root when |g'(x)| is less than 1 there.", "Fixed-point iteration converges near a root when |g'(x)| is greater than 1 there.", 'Every step then multiplies the error by less than 1.'),
    tf('One equation can be written as x = g(x) in several ways, and some may not converge.', 'Every way to write an equation as x = g(x) converges to the same root.', 'Each g has its own slope near the root.'),
    mc('What is a fixed point of g?', 'A value x with g(x) = x', ['A value x with g(x) = 0', "A value x with g'(x) = 0", 'The starting guess'], 'Graphically it is where y = g(x) meets y = x.'),
  ],
  'root-newton': [
    tf('Newton-Raphson needs only one starting value.', 'Newton-Raphson needs two starting values around the root.', 'It is an open method: it follows the tangent at the current point.'),
    tf('Newton-Raphson fails at a point where the slope is 0.', 'Newton-Raphson works best at a point where the slope is 0.', 'A flat tangent never reaches the x-axis, so the formula divides by 0.'),
    mc('Which line does Newton-Raphson follow to the next estimate?', 'The tangent at the current point', ['The line through two earlier points', 'A horizontal line', 'The line y = x'], 'The line through two points is the secant method.'),
    mc('How fast does Newton-Raphson usually converge near a simple root?', 'Quadratically: correct digits about double each step', ['Linearly: the error halves each step', 'It never gets closer', 'In exactly one step'], 'That is why it needs few steps when the first guess is good.'),
  ],
  'root-secant': [
    tf('The secant method does not need the derivative.', 'The secant method needs the derivative of f.', 'It replaces the slope with the slope between two points.'),
    tf('The two starting values of the secant method do not have to surround the root.', 'The two starting values of the secant method must surround the root.', 'It is an open method, so it can also diverge.'),
    mc('Which point does the secant method drop after each step?', 'The older one', ['The one with the same sign as the new one', 'The one farther from 0', 'The newer one'], 'Dropping by sign is what false position does.'),
  ],
  'root-muller': [
    tf("Müller's method can find complex roots.", "Müller's method can only find real roots.", 'The square root in its formula can be of a negative number.'),
    mc("Which curve does Müller's method pass through its points?", 'A parabola through three points', ['A line through two points', 'A cubic through four points', 'A tangent at one point'], 'The secant method uses a line through two points.'),
  ],
  diff: [
    mc('Which difference formula is usually the most accurate for the same small h?', 'Central difference', ['Forward difference', 'Backward difference', 'All three are always equal'], 'Its error shrinks with h², while the others shrink with h.'),
    tf('The central difference is the average of the forward and the backward difference.', 'The central difference is the sum of the forward and the backward difference.', 'Adding both and dividing by 2 leaves (f(a + h) − f(a − h))/(2h).'),
  ],
  euler: [
    tf("Euler's method uses the slope at the start of each step.", "Euler's method uses the slope at the end of each step.", 'It moves along the tangent at the point it already has.'),
    tf("A smaller step usually makes Euler's method more accurate.", "A larger step usually makes Euler's method more accurate.", 'The total error is about proportional to h.'),
  ],
  trapezoid: [
    tf('The trapezoidal rule is exact for a straight line.', 'The trapezoidal rule is exact for every parabola.', 'It replaces the curve with a line between the two ends.'),
    tf('The trapezoidal rule gives too much when the curve bends upward (concave up).', 'The trapezoidal rule gives too little when the curve bends upward (concave up).', 'The straight line lies above the curve.'),
  ],
  simpson: [
    tf("The composite Simpson's 1/3 rule needs an even number of segments.", "The composite Simpson's 1/3 rule needs an odd number of segments.", 'Each parabola covers two segments.'),
    mc("Which curve does Simpson's 1/3 rule put through its points?", 'A parabola', ['A straight line', 'A cubic', 'A circle'], 'The 3/8 rule uses a cubic through four points.'),
    mc("What are the weights in Simpson's 3/8 rule?", '1, 3, 3, 1', ['1, 4, 1', '1, 2, 1', '1, 4, 4, 1'], '1, 4, 1 belongs to the 1/3 rule.'),
  ],
  flipflop: [
    tf('A D flip-flop takes the value of D at the clock edge.', 'A D flip-flop changes to the opposite of D at the clock edge.', 'Its next state is D, whatever the state was.'),
    tf('A T flip-flop keeps its state when T = 0.', 'A T flip-flop keeps its state when T = 1.', 'T = 1 toggles it.'),
    tf('One flip-flop stores one bit.', 'One flip-flop stores two bits, Q and Q′.', 'Q′ is only the opposite of Q, not extra information.'),
    mc('What does a JK flip-flop do when J = K = 1?', 'It toggles', ['It sets', 'It resets', 'The result is not allowed'], 'This is the case an SR flip-flop does not allow.'),
    mc('Which circuit is sequential?', 'A counter', ['A decoder', 'A multiplexer', 'A full adder'], 'A counter remembers its state. The others depend only on their inputs now.'),
  ],
  states: [
    tf('Equivalent states give the same output for every input.', 'Equivalent states only need the same next states, not the same outputs.', 'Both the outputs and where they lead must match.'),
    tf('Removing states does not always reduce the number of flip-flops.', 'Removing a state always saves a flip-flop.', '7 states and 5 states both need 3 flip-flops.'),
  ],
  design: [
    tf('Designing a sequential circuit uses the excitation table.', 'Designing a sequential circuit uses only the characteristic table.', 'You know the present and next state and need the flip-flop inputs.'),
    tf('Analysis starts from the circuit and ends with its state table or diagram.', 'Analysis starts from the state diagram and ends with a circuit.', 'Going from the diagram to a circuit is design.'),
    mc('How are states that are never used written in the table?', "As don't cares (X)", ['As 0', 'As 1', 'They must get their own flip-flop'], 'They can be grouped freely in the K-maps.'),
  ],
  comb: [
    tf('The output of a combinational circuit depends only on its inputs now.', 'The output of a combinational circuit depends on its earlier outputs.', 'It has no memory. A circuit with memory is sequential.'),
    tf('In design, the truth table comes before the Boolean expression.', 'In design, the circuit is drawn before the truth table is made.', 'Understand the problem, fill the table, write the expression, simplify, then draw the gates.'),
    tf("An input that can never happen is a don't care, and may count as 0 or 1.", 'An input that can never happen must have an output of 0.', 'You pick whichever value makes a bigger K-map group.'),
    tf('A plain "or" in a problem also counts the case where both are true.', 'A plain "or" in a problem leaves out the case where both are true.', 'OR is inclusive. Only "exactly one" or "but not both" means XOR. Check how your teacher words it.'),
    mc('How many rows does the truth table of a circuit with 4 inputs have?', '16', ['4', '8', '32'], '2⁴ = 16.'),
    mc('Which of these is NOT a combinational circuit?', 'A flip-flop', ['A decoder', 'A multiplexer', 'A full adder'], 'A flip-flop stores a bit, so it is sequential.'),
    mc('In a word problem, two conditions must hold "at the same time". Which gate joins them?', 'AND', ['OR', 'XOR', 'NOR'], '"At the same time", "both" and "while" all mean AND.'),
  ],
  adder: [
    tf('A half adder has no carry in.', 'A half adder has a carry in.', 'It adds just two bits. The full adder takes the third one.'),
    tf('The sum bit of a full adder is 1 when an odd number of its inputs are 1.', 'The sum bit of a full adder is 1 when two or more of its inputs are 1.', 'Two or more 1s is the rule for the carry out.'),
    mc('What does a half adder need?', 'One XOR gate and one AND gate', ['Two XOR gates', 'One OR gate and one AND gate', 'Two AND gates and one OR gate'], 'Sum = A ⊕ B, carry = AB.'),
    mc('How can you build a full adder from half adders?', 'Two half adders and an OR gate', ['Two half adders and an AND gate', 'Three half adders', 'One half adder and an XOR gate'], 'Each half adder can make a carry. The OR gate joins the two.'),
    mc('In an adder made of a chain of full adders, where does each carry out go?', 'To the carry in of the next higher bit', ['To the carry in of the next lower bit', 'To the sum output', 'Back to its own carry in'], 'Carries move from the lowest bit up.'),
  ],
  subtractor: [
    mc('When does a half subtractor (x − y) borrow?', 'Only when x = 0 and y = 1', ['Only when x = 1 and y = 0', 'Only when both are 1', 'Whenever x and y differ'], 'Only 0 − 1 is negative, so borrow = x′y.'),
    tf('The difference bit of a full subtractor uses the same formula as the sum bit of a full adder.', 'The borrow bit of a full subtractor uses the same formula as the carry out of a full adder.', 'Both are the XOR of three bits. The borrow has x′ where the carry has x.'),
  ],
  decoder: [
    tf('Each output of a decoder is one minterm of its inputs.', 'Each output of a decoder is the OR of all its inputs.', 'Exactly one output is on for each input code.'),
    tf('One decoder can serve several outputs, each with its own OR gate.', 'Each output of a circuit needs its own decoder.', 'All outputs can share the minterms.'),
    mc('What is the most output lines a decoder with n inputs can have?', '2ⁿ', ['n²', '2n', 'n'], 'n bits make 2ⁿ different codes.'),
    mc('What do you need to build a full adder from a decoder?', 'A 3-to-8 decoder and 2 OR gates', ['A 2-to-4 decoder and 2 OR gates', 'A 3-to-8 decoder and 1 OR gate', 'A 3-to-8 decoder and 8 OR gates'], '3 inputs, and two outputs: sum and carry.'),
  ],
  mux: [
    tf('A multiplexer sends one of many inputs to a single output.', 'A multiplexer sends one input to one of many outputs.', 'One input to many outputs is a demultiplexer.'),
    tf('A 4-variable function fits in an 8-to-1 MUX if one variable goes to the data inputs.', 'A 4-variable function always needs a 16-to-1 MUX.', 'Three variables select, and the fourth goes to the data inputs as 0, 1, itself or its complement.'),
    mc('How many select lines does an 8-to-1 multiplexer have?', '3', ['2', '4', '8'], '2³ = 8.'),
    mc('Variable A goes to the data inputs. For one input, only the row with A = 0 is 1. What do you feed it?', 'A′', ['A', '0', '1'], 'The input must be 1 when A is 0.'),
  ],
  demux: [tf('A demultiplexer sends one input to one of many outputs.', 'A demultiplexer joins many inputs into one output.', 'It is the reverse of a multiplexer.')],
  encoder: [
    tf('An encoder does the opposite of a decoder.', 'An encoder is another name for a multiplexer.', 'It turns up to 2ⁿ input lines into an n-bit code.'),
    mc('An encoder has 8 input lines. How many output lines does it need?', '3', ['2', '4', '8'], '2³ = 8.'),
  ],
  comparator: [mc('Which gate tells whether two bits are equal?', 'XNOR', ['XOR', 'NAND', 'OR'], 'XNOR is 1 for 00 and 11.')],
  parity: [tf('XOR of all the bits is 1 when the number of 1s is odd.', 'XOR of all the bits is 1 when the number of 1s is even.', 'Every 1 flips the result once.')],
  base: [
    tf('Each octal digit stands for exactly three binary digits.', 'Each octal digit stands for exactly four binary digits.', '8 = 2³. A hexadecimal digit stands for four.'),
    tf('A digit in base b is always smaller than b.', 'A digit in base b can be equal to b.', 'Base 8 uses only 0 to 7.'),
  ],
  bool: [
    mc("What is (AB)′ by De Morgan's law?", 'A′ + B′', ['A′B′', 'AB′', 'A + B'], 'The bar breaks, and AND becomes OR.'),
    tf('Neighbouring cells in a K-map differ in exactly one variable.', 'Neighbouring cells in a K-map differ in exactly two variables.', 'That is why the columns go 00, 01, 11, 10.'),
    tf('A group in a K-map has 1, 2, 4, 8, ... cells.', 'A group in a K-map can have 3 cells.', 'Each variable that drops out doubles the group.'),
  ],
  'java-cast': [
    tf('Assigning a subclass object to a superclass variable needs no cast.', 'Assigning a subclass object to a superclass variable needs a cast.', 'A Dog is always an Animal, so upcasting is automatic.'),
    tf('Casting an object reference does not change the object itself.', 'Casting an object reference changes the class of the object.', 'It only changes what the compiler lets you do with it.'),
    tf('null instanceof any class is false.', 'null instanceof any class throws a NullPointerException.', 'instanceof is safe to use on null.'),
    mc('When does a bad downcast fail?', 'At run time, with a ClassCastException', ['Never, the object is converted', 'It gives null', 'At run time, with a NullPointerException'], 'The compiler accepts it when the two types are related, and the object is checked when the line runs.'),
    mc('What is (int) 7.9 in Java?', '7', ['8', '7.9', 'An error'], 'Casting to int drops the decimals. It does not round.'),
  ],
  'java-interface': [
    tf('A class can implement several interfaces.', 'A class can implement only one interface.', 'It can extend only one class, but interfaces have no such limit.'),
    tf('The variables of an interface are constants: public, static and final.', 'The variables of an interface are private to it.', 'They are public static final even when you do not write it.'),
    tf('An interface can be used as the type of a variable.', 'An interface cannot be used as the type of a variable.', 'The variable can hold an object of any class that implements it.'),
    mc('Which word does a class use for an interface?', 'implements', ['extends', 'imports', 'inherits'], 'A class extends a class and implements an interface.'),
  ],
  'java-override': [
    tf('Overloaded methods have the same name and different parameters.', 'Overloaded methods have different names and the same parameters.', 'The compiler picks one by looking at the arguments.'),
    tf('A static method cannot be overridden.', 'A static method can be overridden like any other.', 'It belongs to the class. A static method with the same name in a subclass only hides it.'),
    tf('A private method cannot be overridden.', 'A private method can be overridden in a subclass.', 'The subclass does not even see it.'),
    mc('When is it decided which overridden method runs?', 'At run time, by the class of the object', ['At compile time, by the type of the variable', 'At compile time, by the name of the variable', 'When the class is loaded'], 'This is dynamic binding. Overloading is decided at compile time.'),
    mc('What does @Override do?', 'The compiler reports an error if nothing is overridden', ['It makes the method run first', 'It makes the method public', 'It calls the superclass version too'], 'It catches a typo in the name or the parameters.'),
  ],
  'java-super': [
    tf('Constructors are not inherited.', 'A subclass inherits the constructors of its superclass.', 'A subclass calls them with super(...).'),
    tf('A constructor has no return type, not even void.', 'A constructor has the return type void.', 'With a return type it is an ordinary method.'),
    mc('What does super.name() do?', 'Calls the version of name() in the superclass', ['Creates an object of the superclass', 'Calls every version of name()', 'Makes name() public'], 'It is useful inside a method that overrides name().'),
  ],
  'java-abstract': [
    tf('An abstract class can have constructors.', 'An abstract class cannot have constructors.', 'Its subclasses call them through super().'),
    tf('An abstract class can have finished methods too.', 'Every method of an abstract class must be abstract.', 'It may even have no abstract method at all.'),
    tf('A class with an abstract method must be abstract itself.', 'A class with an abstract method can be an ordinary class.', 'Otherwise you could make an object with an unfinished method.'),
    tf('A class cannot be both abstract and final.', 'A class can be both abstract and final.', 'Abstract needs subclasses, and final forbids them.'),
    mc('What does final mean on a variable?', 'It can be given a value only once', ['It is deleted at the end', 'It is shared by all objects', 'Only its own class can see it'], 'For an object, the variable is fixed, but the object can still change.'),
  ],
  'java-access': [
    mc('Which access modifier is the most restrictive?', 'private', ['protected', 'No modifier', 'public'], 'Only the class itself can use a private member.'),
    tf('A subclass cannot use a private attribute of its superclass by name.', 'A subclass can use a private attribute of its superclass by name.', 'It needs a getter, or the attribute must be protected.'),
    tf('A class in the same package can use a protected member.', 'Only subclasses can use a protected member.', 'protected means same package plus subclasses.'),
  ],
  'java-lists': [
    tf('The first element of an ArrayList has index 0.', 'The first element of an ArrayList has index 1.', 'The last one has index size() − 1.'),
    tf('A HashMap keeps at most one value per key.', 'A HashMap keeps every value put under a key.', 'A second put with the same key replaces the value.'),
    mc('What do generics give you?', 'Wrong types are caught when compiling', ['Programs that run faster', 'Lists that sort themselves', 'Methods that run in parallel'], 'They also save you from casting what you take out.'),
  ],
  'java-threads': [
    tf('A class that implements Runnable can still extend another class.', 'A class that implements Runnable cannot extend another class.', 'That is its advantage over extending Thread.'),
    tf('Thread.sleep pauses the thread that calls it.', 'Thread.sleep pauses all threads of the program.', 'Only the current thread sleeps.'),
    tf('A sleeping thread keeps the locks it holds.', 'A sleeping thread gives up the locks it holds.', 'Other threads that need the lock keep waiting.'),
    mc('How do you run a Runnable r in a new thread?', 'new Thread(r).start()', ['r.start()', 'r.run()', 'new Thread(r).run()'], 'Runnable has only run(). The Thread object starts it.'),
    mc('Why is synchronized used?', 'So only one thread at a time runs the critical section', ['To make threads run faster', 'To start all threads at the same moment', 'To stop a thread'], 'Others wait until the lock is free. It prevents race conditions.'),
    mc('What does t.join() do?', 'The calling thread waits until t has finished', ['It merges two threads into one', 'It starts t', 'It stops t at once'], 'It is often used in main to wait for a result.'),
  ],
  javafx: [
    mc('In which order does JavaFX call these methods?', 'init, start, stop', ['start, init, stop', 'init, stop, start', 'start, stop, init'], 'launch() sets it off. stop() is called when the last window closes.'),
    mc('What contains what in JavaFX?', 'Stage, then Scene, then nodes', ['Scene, then Stage, then nodes', 'Nodes, then Scene, then Stage', 'Stage, then nodes, then Scene'], 'The Stage is the window, the Scene is what it shows, and nodes are the parts.'),
    tf('A JavaFX program extends Application and must define start(Stage).', 'A JavaFX program extends Stage and must define start(Application).', 'start is abstract in Application.'),
    tf('The start method of a JavaFX program runs on the JavaFX Application Thread.', 'The start method of a JavaFX program runs on the launcher thread.', 'init runs on the launcher thread, so it must not create a Stage or a Scene.'),
    mc('When does the handle method of an AnimationTimer run?', 'Once in every frame, until the timer is stopped', ['Once, when the timer starts', 'Once every second', 'When a key is pressed'], 'That makes it a good place for a game loop.'),
  ],
  analysis: [
    tf('Analysis goes from a circuit to its state table and diagram.', 'Analysis goes from a state diagram to a circuit.', 'Going from the diagram to the circuit is design.'),
    tf('An arrow in a state diagram leads from the present state to the next state.', 'An arrow in a state diagram leads from the next state to the present state.', 'Its label gives the input, and in a Mealy machine also the output.'),
    mc('What does the label 1/0 on an arrow mean?', 'Input 1, output 0', ['Input 0, output 1', 'Present state 1, next state 0', 'J = 1, K = 0'], 'The input comes before the slash, the output after it.'),
    mc('What do you write down first when you analyse a circuit?', 'The input equations of the flip-flops', ['The state diagram', 'The state table', 'The number of outputs'], 'They come straight from the logic diagram. The table and the diagram follow from them.'),
  ],
  bairstow: [
    tf("Bairstow's method can find complex roots without complex arithmetic.", "Bairstow's method can only find real roots.", 'It looks for a factor x² − rx − s with real numbers r and s, and that factor may have complex roots.'),
    tf("Bairstow's method works only on polynomials.", "Bairstow's method works on any function.", 'It divides by a quadratic, which needs a polynomial.'),
    mc("What does Bairstow's method drive to zero?", 'The two remainders b₁ and b₀', ['The coefficients c₁ and c₂', 'r and s', 'The highest coefficient'], 'Without a remainder, x² − rx − s divides the polynomial exactly.'),
  ],
  ohm: [
    tf('Resistors in series carry the same current.', 'Resistors in series have the same voltage.', 'There is only one path. The voltage is shared between them.'),
    tf('Resistors in parallel have the same voltage.', 'Resistors in parallel always carry the same current.', 'Both ends are joined. The smaller resistance gets more current.'),
    tf('The total of resistors in parallel is smaller than the smallest of them.', 'The total of resistors in parallel is larger than the largest of them.', 'Every extra path lets more current through.'),
  ],
  detector: [
    tf('In a Moore machine, the output depends only on the state.', 'In a Moore machine, the output depends on the state and the input.', 'State and input together: that is a Mealy machine.'),
    mc('What does overlapping mean for a pattern detector?', 'The end of one match can be the start of the next', ['It looks for two patterns at once', 'It ignores repeated bits', 'It needs two clocks'], 'For 101, the input 10101 has two matches with overlapping.'),
  ],
};

// Formula sheet and what each letter means: [name, formula, note].
export const FORMULAS = {
  heap: [['Children of node i (counting from 1)', 'left = 2i, right = 2i + 1'], ['Parent of node i (counting from 1)', '⌊i / 2⌋'], ['Counting from 0 instead', 'left = 2i + 1, right = 2i + 2, parent = ⌊(i − 1) / 2⌋']],
  hash: [['Division method', 'h(k) = k mod m', 'm = number of slots'], ['Load factor', 'α = n / m', 'n = keys stored, m = slots']],
  'hash-open': [['Linear probing', 'h(k, i) = (h′(k) + i) mod m'], ['Quadratic probing', 'h(k, i) = (h′(k) + c₁i + c₂i²) mod m'], ['Double hashing', 'h(k, i) = (h₁(k) + i · h₂(k)) mod m']],
  graph: [['Sum of all degrees (undirected)', '2 · |E|'], ['Most edges in a simple undirected graph', 'n(n − 1) / 2'], ['Edges in a tree with n vertices', 'n − 1']],
  bfs: [['Running time of BFS (adjacency list)', 'O(V + E)']],
  dfs: [['Running time of DFS (adjacency list)', 'O(V + E)']],
  'root-bisection': [['Bisection: next estimate', 'XR = (XL + XU) / 2'], ['Bisection: iterations for an error of at most E', 'n ≥ log₂((XU − XL) / E)', 'round up'], ['Approximate relative error', 'ea = |(new − old) / new| × 100%']],
  'root-falsepos': [['False position: next estimate', 'XR = XU − f(XU)(XL − XU) / (f(XL) − f(XU))']],
  'root-fixed': [['Fixed-point iteration', 'x₍ᵢ₊₁₎ = g(xᵢ)', 'converges near the root when |g′(x)| < 1']],
  'root-newton': [['Newton-Raphson', 'x₍ᵢ₊₁₎ = xᵢ − f(xᵢ) / f′(xᵢ)']],
  'root-secant': [['Secant method', 'x₍ᵢ₊₁₎ = xᵢ − f(xᵢ)(x₍ᵢ₋₁₎ − xᵢ) / (f(x₍ᵢ₋₁₎) − f(xᵢ))']],
  'root-muller': [['Müller: a, b and c', 'a = (d₁ − d₀) / (h₁ + h₀), b = a·h₁ + d₁, c = f(x₂)', 'h₀ = x₁ − x₀, h₁ = x₂ − x₁, d = the slopes between the points'], ['Müller: next estimate', 'x₃ = x₂ − 2c / (b ± √(b² − 4ac))', 'use the sign that makes the bottom bigger in size']],
  diff: [['Forward difference', 'f′(x) ≈ (f(x + h) − f(x)) / h', 'error O(h)'], ['Backward difference', 'f′(x) ≈ (f(x) − f(x − h)) / h', 'error O(h)'], ['Central difference', 'f′(x) ≈ (f(x + h) − f(x − h)) / 2h', 'error O(h²)']],
  euler: [["Euler's method", 'y₍ᵢ₊₁₎ = yᵢ + h · f(xᵢ, yᵢ)', 'h = step size']],
  trapezoid: [['Trapezoidal rule', 'I ≈ (b − a) · (f(a) + f(b)) / 2'], ['Trapezoidal rule, n strips', 'I ≈ (h / 2)(f(x₀) + 2 · Σ inner values + f(xₙ))', 'h = (b − a) / n']],
  simpson: [["Simpson's 1/3 rule", 'I ≈ (h / 3)(f(x₀) + 4f(x₁) + f(x₂))', 'h = (b − a) / 2'], ["Simpson's 3/8 rule", 'I ≈ (3h / 8)(f(x₀) + 3f(x₁) + 3f(x₂) + f(x₃))', 'h = (b − a) / 3']],
  flipflop: [['D flip-flop', 'Q(t+1) = D'], ['T flip-flop', 'Q(t+1) = T ⊕ Q'], ['JK flip-flop', 'Q(t+1) = JQ′ + K′Q'], ['SR flip-flop', 'Q(t+1) = S + R′Q', 'S and R never both 1']],
  design: [['Flip-flops needed for n states', '⌈log₂ n⌉'], ['JK excitation (Q → next)', '0→0: 0X, 0→1: 1X, 1→0: X1, 1→1: X0'], ['SR excitation (Q → next)', '0→0: 0X, 0→1: 10, 1→0: 01, 1→1: X0'], ['T excitation', 'T = Q ⊕ Q(t+1)'], ['D excitation', 'D = Q(t+1)']],
  comb: [['Rows in a truth table', '2ⁿ', 'n = number of inputs'], ['Sum of minterms', 'F = Σm(rows where F is 1)', '0 = letter with a mark, 1 = plain letter']],
  adder: [['Half adder', 'Sum = A ⊕ B, Carry = AB'], ['Full adder', 'Sum = A ⊕ B ⊕ Cin = Σm(1, 2, 4, 7), Cout = AB + Cin(A ⊕ B) = Σm(3, 5, 6, 7)']],
  subtractor: [['Half subtractor (x − y)', 'Difference = x ⊕ y, Borrow = x′y'], ['Full subtractor (x − y − z)', 'Difference = x ⊕ y ⊕ z, Borrow = x′y + x′z + yz']],
  decoder: [['Any function with a decoder', 'n-to-2ⁿ decoder + one OR gate per output', 'n = number of inputs']],
  mux: [['4-to-1 multiplexer', 'F = S₁′S₀′I₀ + S₁′S₀I₁ + S₁S₀′I₂ + S₁S₀I₃'], ['Data input rule (variable X left over)', 'no row 1 → 0, both → 1, only X = 1 → X, only X = 0 → X′'], ['Size for n variables', '2ⁿ⁻¹-to-1 with one variable on the data inputs, 2ⁿ-to-1 with none']],
  demux: [['Demultiplexer', '1 input, n select lines, 2ⁿ outputs']],
  encoder: [['Octal-to-binary encoder', 'x = D₄ + D₅ + D₆ + D₇, y = D₂ + D₃ + D₆ + D₇, z = D₁ + D₃ + D₅ + D₇']],
  comparator: [['Bits are equal', 'Xᵢ = AᵢBᵢ + Aᵢ′Bᵢ′'], ['A = B (4 bits)', 'X₃X₂X₁X₀'], ['A > B (4 bits)', 'A₃B₃′ + X₃A₂B₂′ + X₃X₂A₁B₁′ + X₃X₂X₁A₀B₀′']],
  parity: [['Odd number of 1s', 'P = A ⊕ B ⊕ C ⊕ …']],
  analysis: [['Rows in a full state table', '2ᵐ⁺ⁿ', 'm = flip-flops, n = inputs'], ['Most states', '2ᵐ', 'm = flip-flops']],
  bairstow: [['Bairstow: b values', 'bₙ = aₙ, bₙ₋₁ = aₙ₋₁ + r·bₙ, bᵢ = aᵢ + r·bᵢ₊₁ + s·bᵢ₊₂'], ['Bairstow: corrections', 'c₂Δr + c₃Δs = −b₁, c₁Δr + c₂Δs = −b₀'], ['Bairstow: the two roots', 'x = (r ± √(r² + 4s)) / 2']],
  ohm: [["Ohm's law", 'V = I · R'], ['Series', 'R = R₁ + R₂ + …'], ['Parallel', '1/R = 1/R₁ + 1/R₂ + …', 'for two: R = R₁R₂ / (R₁ + R₂)']],
  detector: [['States for a pattern of n bits', 'Moore: n + 1, Mealy: n']],
  bool: [["De Morgan's laws", '(A + B)′ = A′B′ and (AB)′ = A′ + B′'], ['Absorption', 'A + AB = A and A(A + B) = A']],
};
for (const [id, name, cost] of [['insertion', 'Insertion sort', 'best O(n), average and worst O(n²)'], ['selection', 'Selection sort', 'always O(n²)'], ['merge', 'Merge sort', 'always O(n log n), extra space O(n)'], ['quick', 'Quicksort', 'best and average O(n log n), worst O(n²)'], ['heap', 'Heapsort', 'O(n log n), in place'], ['counting', 'Counting sort', 'O(n + k), k = largest value'], ['radix', 'Radix sort', 'O(d(n + k)), d = digits']]) FORMULAS['sort-' + id] = [[name + ': running time', cost]];
