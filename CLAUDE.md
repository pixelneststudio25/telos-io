# Working on Telos

Follow docs/UI-RULES.md for every screen change.

## Focus rings (never a rectangle)

Nothing that takes input, and no button, link or logo, may show a square-cornered box when tapped or focused.

- The global rules in `src/styles/app.css` handle this. Don't override them per screen.
- A text field is either rounded itself (`rounded-*` on the input), or bare inside a `rounded-*` frame that is its direct parent.
- Never add `outline-*` or `ring-*` focus classes to an input or textarea.
- A button, link or logo that isn't round gets a `rounded-*` class matching its shape.
- Check every new field by clicking into it and by tabbing to it.
