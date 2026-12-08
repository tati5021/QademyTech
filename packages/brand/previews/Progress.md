# Progress

A progress bar shows how much of a course a learner has finished. Structure: `q-progress` (6px teal-100 track, radius-full) with a `__bar` (teal-500 fill) whose width is the percentage.

- Always pair it with a text label (*45% complete*); the bar alone is not enough.
- Use `role="progressbar"` with `aria-valuenow`, `aria-valuemin`, `aria-valuemax` and a label.
- At 100%, switch the label to success-600 text with the next step (*get your certificate*).
