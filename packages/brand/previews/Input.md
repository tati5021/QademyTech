# Input

A text field collects one value, with its label above and a hint or error below. Structure: `q-field` wrapping `__label`, a `q-input` and `__hint` or `__error`.

- Always a visible label (label style, 14/20 semibold); placeholders are examples, never labels.
- 44px tall, 16px text (prevents zoom on iOS), 1px border-strong border (3.2:1), radius-md.
- Focus: 2px `focus` ring. Error: danger-600 border plus an error message saying how to fix it; set `aria-invalid="true"` and link the message with `aria-describedby`.
