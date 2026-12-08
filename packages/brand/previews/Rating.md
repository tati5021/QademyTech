# Rating

A rating shows a course's average score, stars and number of ratings, in that order. Classes: `q-rating` with `__value` (amber-600 bold, 5.1:1), `__stars` (five 14px stars in `rating` amber-500, half stars allowed) and `__count` (caption, secondary).

- One decimal: *4.7*. Count in parentheses with thousands separators: *(12,480)*.
- Give the whole group an `aria-label` like "Rated 4.7 out of 5 from 12,480 ratings"; the stars are `aria-hidden`.
- Hide the rating until a course has at least 5 ratings; show the *New* badge instead.
