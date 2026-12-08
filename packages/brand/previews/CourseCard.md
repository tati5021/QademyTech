# CourseCard

The course card is Qademy's most repeated element: it sells one course in a grid or carousel. Structure: `q-card` (one link wrapping everything, 280px wide) → `__thumb` (16:9, radius-md, 1px border) → `__title` (card-title, 2-line clamp) → `__meta` (instructor names) → a Rating → `__price` (current price bold, list price struck through in text-secondary) → optional Badge.

- The consumer provides the thumbnail image (16:9, at least 480×270) with empty `alt`, since the title already names the course.
- Hover lifts the thumbnail with shadow-md and underlines the title; there is no scale animation.
- Free courses show *Free* in place of the price. No list price when there is no discount.
- At most one badge. Don't put buttons inside the card; *Add to cart* lives in the hover popover or on the course page.
