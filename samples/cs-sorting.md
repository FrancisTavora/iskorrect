# Sorting Algorithms
Subject: CMSC 123 Data Structures
Exam: 20 T/F 15 MCQ 5 ID 3 ordering
Focus: Quicksort

## Basics
TL;DR: Sorting puts items in order. Algorithms differ in speed, memory and whether equal items keep their order.
A sorting algorithm arranges items in a given order. Comparison sorts cannot do better than O(n log n) in the worst case.
Stable sort: a sort that keeps equal items in their original order
In-place sort: a sort that uses only O(1) extra memory
Comparison sort: a sort that orders items only by comparing pairs of them
Edge: An empty array and a one-element array are already sorted.
Edge: Arrays with many duplicates can make a naive quicksort slow.
T: Merge sort is stable
F: Quicksort is stable | Partitioning can swap equal items past each other.

## Bubble sort and insertion sort
TL;DR: Simple sorts that compare neighbors. Slow on big inputs, fine on small or nearly sorted ones.
Bubble sort runs in O(n²) time in the worst case. Insertion sort runs in O(n) time when the array is already sorted.
Bubble sort: a sort that repeatedly swaps adjacent items that are out of order
Insertion sort: a sort that grows a sorted prefix by inserting each new item into place
Insertion sort steps:
1. Start with the second element as the key
2. Compare the key with the elements before it
3. Shift every larger element one position to the right
4. Insert the key into the gap
5. Move to the next element and repeat
Remember: Insertion sort is the best choice for small or nearly sorted arrays.
F: Bubble sort is O(n log n) in the worst case | It is O(n²).

## Merge sort
TL;DR: Split the array in half, sort each half, then merge the two sorted halves.
Merge sort always runs in O(n log n) time. It needs O(n) extra memory for merging.
Divide and conquer: solving a problem by splitting it into smaller copies of itself
Merge: combining two sorted lists into one sorted list
Merge sort steps:
1. Split the array into two halves
2. Recursively sort the left half
3. Recursively sort the right half
4. Merge the two sorted halves
T: Merge sort is not in-place in its usual array form

## Quicksort
TL;DR: Pick a pivot, put smaller items left and bigger items right, then sort both sides.
Quicksort runs in O(n log n) time on average. Its worst case is O(n²), which happens when the pivot is always the smallest or largest item.
Pivot: the element quicksort uses to split the array
Partition: rearranging the array so items smaller than the pivot come before it
Lomuto partition: a partition scheme that uses the last element as the pivot
Quicksort steps:
1. Pick a pivot
2. Partition the array around the pivot
3. Recursively quicksort the left part
4. Recursively quicksort the right part
Edge: An already sorted array is the worst case for a last-element pivot.
Remember: Randomizing the pivot makes the worst case very unlikely.
Q: What is the worst-case time of quicksort?
a) O(n)
b) O(n log n)
c) O(n²) *
d) O(log n)
Why: A bad pivot leaves one side with n-1 items every time.
Classmate: Which sort did the prof say is used by most library sort functions for small arrays? A: insertion sort
Essay: When would you choose merge sort over quicksort?
Model: When you need a stable sort or a guaranteed O(n log n) worst case, for example when sorting linked lists or records by a second key.
- Mention stability
- Mention worst-case time
- Mention memory use
