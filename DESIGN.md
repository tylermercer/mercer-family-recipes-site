# Mercer Family Recipes — Style Guide

A cleaner, high-contrast look for the recipe site, built around a **yellow-orange** accent and **high legibility**, with light and dark themes. It builds on the [design principles distilled from Innerhelm and the personal website](design-docs/2026-11-25-design-principles.md).

A visual preview of the tokens and core components in both themes is in [`design-docs/2026-11-25-style-guide-preview.html`](design-docs/2026-11-25-style-guide-preview.html) (screenshot: [`design-docs/2026-11-25-style-guide-preview.png`](design-docs/2026-11-25-style-guide-preview.png)).

## Goals

1. **Readable mid-task.** People use this site while cooking: a phone propped up across the counter, flour on their hands, a quick glance between steps. Text is large, high-contrast, and set in a typeface designed for legibility.
2. **High contrast, everywhere.** All text meets **WCAG AAA (7:1)**. Borders and other non-text indicators meet at least 3:1. Neither theme has low-contrast "subtle gray" text.
3. **Sharp, flat, and quiet.** Square corners and solid fills. Borders only where a control needs one to be recognizable. Structure comes from spacing, fills, and the occasional accent rule. No shadows, gradients, or rounded cards.
4. **Warm, not loud.** The yellow-orange is the kitchen-light accent: it marks what's actionable and what's done. It never fills large areas.

---

## Color

### Tokens

Semantic tokens replace the generated Radix `--primary-*` / `--gray-*` scales. Components use **only** these names.

| Token | Role | Light | Dark |
|---|---|---|---|
| `--color-bg` | Page background | `#FFFDF7` warm paper | `#14110C` warm near-black |
| `--color-surface` | Cards, list items, code, blockquotes | `#FAF3E3` | `#211C14` |
| `--color-text` | Body text, headings, icons | `#17130C` | `#F7F1E4` |
| `--color-text-muted` | Metadata, captions, labels | `#4D4536` | `#CFC4AE` |
| `--color-border` | The few borders there are: checkboxes and text inputs. Deliberately quieter than text, so an idle field never looks focused | `#7A705E` | `#8A806C` |
| `--color-rule` | Rare 1px dividers (e.g. above the footer) | `#8C8270` | `#7A705E` |
| `--color-accent` | Accent **fill**: primary buttons, checked boxes, highlights | `#F5A70A` | `#FFB51F` |
| `--color-on-accent` | Text and icons on an accent fill | `#17130C` | `#14110C` |
| `--color-accent-strong` | Accent as a **line or indicator**: blockquote rule, list markers, step numbers | `#A86400` | `#FFB51F` |
| `--color-accent-soft` | Tinted backgrounds: hover rows, "done" ingredients, search highlights | `#FFE9B8` | `#3D2C0A` |
| `--color-pattern` | The tiled pattern on the title band (decoration only, never text) | `#EEDFBE` | `#30291D` |
| `--color-link` | Link text | `#764000` | `#FFC24D` |
| `--color-link-hover` | Link hover and active | `#4A2800` | `#FFE0A3` |
| `--color-focus` | Focus ring | `#17130C` | `#FFB51F` |
| `--color-danger` | Destructive actions and errors (darker than the current `#d3003c`, which is only 5.4:1) | `#9E002D` | `#FF8FA6` |
| `--color-backdrop` | The dimmed page behind a modal dialog (never text) | `rgb(23 19 12 / 0.6)` | `rgb(0 0 0 / 0.75)` |

> ⚠️ **The light-mode accent is a fill, never text.** `#F5A70A` on the paper background is only **2.0:1**, so it can't be used for text or thin lines; use `--color-accent-strong` for accent-colored lines in light mode. Accent fills don't need an outline as long as they carry their own high-contrast content: a button's dark label (9.2:1), a check mark inside a bordered checkbox. Never use an accent fill *alone* to signal state.

### Measured contrast

Ratios below are WCAG 2.x contrast ratios.

| Pair | Light | Dark | Target |
|---|---|---|---|
| `text` on `bg` | 18.2 | 16.7 | 7:1 |
| `text` on `surface` | 16.7 | 15.0 | 7:1 |
| `text` on `accent-soft` | 15.5 | 11.9 | 7:1 |
| `text-muted` on `bg` | 9.3 | 10.9 | 7:1 |
| `text-muted` on `surface` | 8.6 | 9.8 | 7:1 |
| `text-muted` on `accent-soft` | 7.9 | 7.8 | 7:1 |
| `link` on `bg` | 8.2 | 11.7 | 7:1 |
| `link` on `surface` | 7.6 | 10.5 | 7:1 |
| `link` on `accent-soft` | 7.0 | 8.4 | 7:1 |
| `link-hover` on `bg` | 12.9 | 14.7 | 7:1 |
| `on-accent` on `accent` | 9.2 | 10.7 | 7:1 |
| `danger` on `bg` / `surface` | 8.3 / 7.6 | 8.7 / 7.8 | 7:1 |
| `border` on `bg` / `surface` / `accent-soft` | 4.8 / 4.4 / 4.1 | 4.8 / 4.3 / 3.5 | 3:1 |
| `accent-strong` on `bg` / `surface` | 4.6 / 4.2 | 10.7 / 9.6 | 3:1 |
| `rule` on `bg` | 3.7 | 3.9 | 3:1 |
| `text` / `text-muted` / `link` on `pattern` | 14.0 / 7.2 / 6.4 ⚠️ | 12.8 / 8.3 / 9.0 | 7:1 |
| `accent` on `bg` | 2.0 ⚠️ | 10.7 | fill only |
| `on-accent` (focus ring on a done timer) on `accent` | 9.2 | 10.7 | 3:1 |

If a token changes, re-check it against every background it can sit on.

### CSS

Theme switching keeps the existing mechanism: the system preference by default, overridden by `data-theme="light|dark"` on `<html>`.

```scss
@layer theme {
    @mixin light-colors {
        color-scheme: light;
        --color-bg: #FFFDF7;
        --color-surface: #FAF3E3;
        --color-text: #17130C;
        --color-text-muted: #4D4536;
        --color-border: #7A705E;
        --color-rule: #8C8270;
        --color-accent: #F5A70A;
        --color-on-accent: #17130C;
        --color-accent-strong: #A86400;
        --color-accent-soft: #FFE9B8;
        --color-pattern: #EEDFBE;
        --color-link: #764000;
        --color-link-hover: #4A2800;
        --color-focus: #17130C;
        --color-danger: #9E002D;
        --color-backdrop: rgb(23 19 12 / 0.6);
    }

    @mixin dark-colors {
        color-scheme: dark;
        --color-bg: #14110C;
        --color-surface: #211C14;
        --color-text: #F7F1E4;
        --color-text-muted: #CFC4AE;
        --color-border: #8A806C;
        --color-rule: #7A705E;
        --color-accent: #FFB51F;
        --color-on-accent: #14110C;
        --color-accent-strong: #FFB51F;
        --color-accent-soft: #3D2C0A;
        --color-pattern: #30291D;
        --color-link: #FFC24D;
        --color-link-hover: #FFE0A3;
        --color-focus: #FFB51F;
        --color-danger: #FF8FA6;
        --color-backdrop: rgb(0 0 0 / 0.75);
    }

    :root, [data-theme="light"] { @include light-colors; }
    [data-theme="dark"] { @include dark-colors; }
    @media (prefers-color-scheme: dark) {
        :root:not([data-theme="light"]) { @include dark-colors; }
    }
}
```

Also set `<meta name="theme-color">` to `--color-bg` for each scheme, so mobile browser chrome matches the page. When the theme toggle pins a theme, both tags switch to that theme's color (`syncThemeColorMeta`).

---

## Typography

### Faces

| Role | Face | Package | Fallback |
|---|---|---|---|
| Body, UI, ingredients, steps | **Atkinson Hyperlegible Next** | `@fontsource-variable/atkinson-hyperlegible-next` | `system-ui, sans-serif` |
| Headings, buttons, labels | **Figtree** (also used on the personal website) | `@fontsource-variable/figtree` | `Arial, sans-serif` |

Atkinson Hyperlegible was designed by the Braille Institute so that easily confused characters (`1 l I`, `0 O`, `rn m`) stay distinct. On a recipe site that matters for quantities like "1 ½ tsp" vs "l ½ tsp", and "10" vs "1O". Figtree gives headings and labels a clean, geometric voice that pairs well with it.

```scss
--font-body: 'Atkinson Hyperlegible Next Variable', system-ui, sans-serif;
--font-heading: 'Figtree Variable', Arial, sans-serif;
--font-label: var(--font-heading);
```

Turn on tabular, lining figures in ingredient lists so quantities line up: `font-variant-numeric: tabular-nums lining-nums;`.

### Scale

Raise the base size. Recipes are read from a distance.

- **Base (`--step-0`):** 18px on mobile up to 20px on desktop. That's a Utopia `minFontSize: 18`, `maxFontSize: 20`, with the type scale ratio rising from 1.2 to 1.25.
- **Body line-height:** 1.6. **Headings:** 1.1–1.25.
- **Measure:** every page uses the same centered ~65ch column (`u-guttered`), like Innerhelm's pages: recipes, the homepage, and the family/tag lists. `u-guttered-lg` (90ch) is reserved for future content that genuinely needs width, like a grid of photos.

| Element | Size | Weight | Face | Notes |
|---|---|---|---|---|
| `h1` (recipe title) | `--step-4` | 800 | heading | `text-wrap: balance` |
| `h2` (Ingredients, Steps) | `--step-2` | 750 | heading | No decoration; size and weight carry it |
| `h3` | `--step-1` | 700 | heading | |
| Body | `--step-0` | 400 | body | |
| Steps (`ol`) | `--step-0` | 400 | body | Numbers in heading face, 700, `--color-accent-strong` |
| Labels / metadata | `--step--1` | 600 | label | `--color-text-muted`; uppercase with `letter-spacing: 0.04em` for short labels only |

Headings use `--color-text`, not a tinted hue. Contrast takes priority over atmosphere.

---

## Shape, borders, and space

- **Corner radius: `0`. No exceptions** for buttons, inputs, cards, chips, modals, images, or focus rings. Circles are allowed only for things that are genuinely round.
- **No shadows.** No `box-shadow` or `drop-shadow` for elevation. A modal is set apart by its backdrop and its `--color-bg` panel.
- **Few borders.** Like Innerhelm and the personal website, a border is the exception. The full list:
  - **Checkboxes:** `2px solid var(--color-border)`. An empty box has to be visible.
  - **Text inputs** (the search box): `2px solid var(--color-border)`. A field has to read as a field. The border color is mid-contrast (about 4.8:1) so an idle field never looks focused; the focus ring is the high-contrast line.
  - **Left accent rule** on blockquotes and tips: `3px solid var(--color-accent-strong)`. This is the one decorative line, shared with both sibling sites.
  - **Focus ring** (an outline, not a border): see below.
- **Everything else is borderless.** That covers buttons, cards, list rows, chips, badges, headings, disclosures, and modals. Separate items with space (the `l-stack` gap), group them with a `--color-surface` fill, and show state with `--color-accent-soft` or `--color-accent` fills.
- **Dividers are rare.** Use a `1px --color-rule` line only where space alone can't separate two regions, such as above a footer. Never use one between list items.
- **Space:** keep the Utopia space scale and the layout primitives (`l-stack`, `l-cluster`, `l-center`, `l-sidebar`). Prefer `gap` over margins.
- **Touch targets:** at least 44×44px for anything tappable, especially the ingredient checkboxes and the keep-awake toggle.

---

## Components

### Title band

The top of every page (navbar plus title section: the homepage title, intro, and search; a recipe's title, meta, tags, and Favorite button; a tag or family page's title) sits on a full-bleed band, `.u-hero`. It's a `--color-surface` fill with a tiled circles-and-diamonds line pattern in `--color-pattern`, reaching from the top of the page to both viewport edges. This is the one patterned surface on the site; nothing else gets a texture.

- The pattern is a CSS mask filled with `--color-pattern`, so it follows the theme. Keep `--color-pattern` close to `--color-surface`: text crosses the lines. The light-mode link color dips to 6.4:1 where a line passes under it, which is accepted for this thin, decorative line only.
- Chips on the band use a `--color-bg` fill instead of `--color-surface`, so they stay visible.
- The band is left out of print.

### Links

- `--color-link`, always underlined, `text-decoration-thickness: max(1px, 0.08em)`, `text-underline-offset: 0.18em`.
- On hover, switch to `--color-link-hover` and thicken the underline to 2px.
- Recipe titles in lists can drop the underline, but bring it back on hover and focus.

### Focus

Every focusable element gets the same ring: `outline: 3px solid var(--color-focus); outline-offset: 2px;` on `:focus-visible`. Don't suppress it, and don't give it a radius.

### Buttons

| Variant | Fill | Text | Border | Hover |
|---|---|---|---|---|
| **Primary** (one per view, e.g. "← Back") | `--color-accent` | `--color-on-accent` | none | `--color-text` fill, `--color-bg` text (inverts) |
| **Secondary** (favorite, copy ingredient list, reset checklist, recipe scale, theme toggle) | `--color-accent-soft` | `--color-text` | none | `--color-accent` fill, `--color-on-accent` text |
| **Danger** | `--color-danger` | `--color-bg` | none | `--color-text` fill, `--color-bg` text |

Use the heading face at 700 weight with `--step--1`/`--step-0` sizes, and padding `var(--space-2xs) var(--space-s)`. Leave text in sentence case. Use **no transition on color**: the state change should be instant and crisp. Disabled buttons: `opacity: 0.55`, `cursor: not-allowed`, no hover change.

### Inputs (search box, any future forms)

- `--color-bg` fill, 2px `--color-border`, radius 0, body face at `--step-0`. This is one of the few bordered elements.
- Placeholder in `--color-text-muted`. It still has to meet 7:1, so the muted token works here.
- Labels sit above the input in the label voice.
- Once the reader has left a field invalid (`:user-invalid`, so an untouched required field isn't flagged), its border turns `--color-danger`. An error message sits under the field, in `--color-danger` at `--step--1`, 600 weight, and starts with what to do.

### Forms (the account pages)

- A single column (`l-stack`) at most 36rem wide, with the primary button below the fields, labeled with what it does ("Sign in with a passkey", "Make my passkey", "Save name"). Progress and results go in a `role="status"` line under the button, in the label voice.
- Sections of the account page (Passkeys) get an `h2` at `--step-1`. Secondary actions there (adding a passkey) are secondary buttons.
- Notices ("First time here?", a missing invite link) are a flat `--color-surface` panel padded `--space-s`: no border or rule. An error notice sets its text in `--color-danger`, 600 weight.
- The pages start with the title band, like every other page: "← All recipes" on the left, and the navbar's Account link (a secondary button with a person icon, shown only while accounts are on) on the right.

### Navbar on a phone

Below 40rem, the navbar's labeled buttons (Account, Install) drop their visible text and become square 44px icon buttons like the theme toggle, their labels kept for screen readers (`u-sr-only-narrow`). Otherwise they crowd the homepage title and wrap the back button.

### Destructive actions

Put one behind a disclosure under a 1px `--color-rule` hairline: its summary is in `--color-danger`, and the action inside is a danger button. Its content is indented under the summary text, like other disclosures. (The account page had one for deleting the account, until accounts became the family's fixed list.)

### Recipe tools

Above the ingredients sit the scale controls; under them, "Keep screen awake" as a plain labeled checkbox (label voice, no button fill) and the "More options" disclosure for the less-used actions.

### Ingredient checklist

This is the signature interaction, so give it the most care.

- **Checkbox:** a custom 1.25em square with a 2px `--color-border` border and radius 0.
  - When checked, fill it with `--color-accent` and draw a `--color-on-accent` check mark.
- **Row:** the whole row is the hit target, padded to at least 44px tall. No dividers between rows; the padding separates them.
- **Checked row:**
  - The text stays at full contrast. Don't fade it to gray, because that hurts legibility.
  - Instead, set a `--color-accent-soft` background and `text-decoration: line-through` with `text-decoration-color: var(--color-accent-strong)` and `text-decoration-thickness: 2px`.
- **Quantities:** `tabular-nums`, and optionally bold the leading quantity so it scans as a column.
- **Scaling:** the "Scale" group (½× 1× 2× 3×) is a row of secondary buttons. The chosen factor has `aria-pressed="true"`, an accent fill, and an underline, so the state isn't carried by color alone. Scaled amounts are bold on a `--color-accent-soft` fill. While scaled, a label-voice note says only the ingredient amounts change. The "Recipe at a glance" table's amounts scale with the list. At 1× the doc's own text comes back exactly. An "Other" text input (bordered, like every input) follows the presets and takes any factor up to 50×: decimals, fractions, or mixed numbers. It scales as you type, and flags a bad value in `--color-danger` (border and message) only on Enter or blur.
- **Source strikethroughs are removed.** Docs often carry strikethrough left over from checking items off in Google Docs. The loader strips it (keeping the text) so only the checkbox state ever strikes a row through.

### Recipe list items (home, family, tag pages)

- Plain, borderless rows separated by the `l-stack` gap. No dividers and no card outlines.
- Title in the heading face at `--step-1`, 700. Metadata line in the label voice: `Mom & Dad • Last modified 9/26/2026`.
- Hover: `--color-accent-soft` background across the whole row, with no movement or scaling.
- The "work in progress" badge is a square chip with an `--color-accent-soft` fill, label voice, `--step--2`, and no border.

- **Favorites** (saved per browser in localStorage) get a small filled star after the title in `--color-accent-strong`, which keeps titles aligned. The homepage list moves them to the top in alphabetical order. On a recipe page the "Favorite" button sits under the meta line: pressed, it takes an accent fill and its outline star fills in, so the state isn't carried by color alone.

- **Lists** are named collections, also saved per browser; Favorites is the built-in one. On a recipe page a secondary "Lists" button sits next to "Favorite". It shows a count when the recipe is in any lists. While open it takes the accent fill and its caret flips. Its panel opens in place below the buttons on a `--color-bg` fill, with a checkbox row per list and a "New list" field. The homepage shows a "Your lists" row of chips only once the user has made a list, with Favorites included. A chip filters "All recipes" to that list. The chosen chip gets an accent fill plus an underline. While a list of the user's own is chosen, "Rename list" and "Delete list" sit by the heading.

### Tags and family chips

Borderless square chips: `--color-surface` fill, `--color-text`, label voice, `#` prefix for tags. Hover uses an `--color-accent-soft` fill. The active or current chip has an `--color-accent` fill with `--color-on-accent` text.

### Disclosure (`details` / `summary`: "By family", "By tag")

- `summary` uses the heading face at `--step-1`, 700, with a custom square marker (`▸` / `▾`) in `--color-accent-strong`.
- Small disclosures, like a recipe's "More options" (which holds "Copy ingredient list" and "Reset checklist"), use `--step--1` and a 44px-tall summary.
- Open state: the content is indented under the summary text. No bar or border.

### Dialogs

Use `confirmDialog` / `alertDialog` (`src/utils/dialog.ts`) instead of the browser's `confirm()` and `alert()`.

- A native `<dialog>` opened as a modal, so the page behind it is inert and Escape cancels. It's `role="alertdialog"`, named by its title and described by its message.
- A `--color-bg` panel up to 32rem wide over a `--color-backdrop` scrim. No border, shadow, or radius. Title in the `h2` style; the message in body text.
- Buttons at the bottom right: Cancel (secondary) first, then the action. Label the action with what it does ("Delete list"), not "OK". A destructive action uses the danger button and starts focus on Cancel.
- Clicking the backdrop cancels. Closing returns focus to whatever opened the dialog.
- `promptDialog` adds one labeled text field (bordered, like every input), focused with its text selected. Enter confirms. A validation error keeps the dialog open: the message shows under the field in `--color-danger`, which also colors the field's border, and it's announced and tied to the field with `aria-describedby`.

### Cooking timers

Durations in a recipe ("for 30-40 minutes") start timers, which then count down in a bar pinned to the bottom of the screen on every page (`CookingTimers.astro`, in the shared layout).

- **Duration phrases** are found in the browser (`parseDurations`, `markDurations`), so with JavaScript off, in print, and in the Pagefind index they're plain text. Each becomes a `<button class="c-duration">` (it starts an action, so it isn't a link) that reads as inline link text: `--color-link`, a **dotted** underline (`max(2px, 0.1em)`, so the dots are visible) that thickens on hover with `--color-link-hover`, and the standard focus ring. The dotted line is what sets it apart from a real link. Padding with a matching negative margin stretches its hit area to about 2em tall without moving the surrounding lines. In a checked ingredient row it draws the row's strikethrough itself, and tapping it never toggles the row.
- **The setup dialog** is the standard dialog with time fields and a label. The fields are short bordered inputs in the heading face at `--step-2`, tabular figures, each followed by its unit ("30 Minutes"), grouped under a "Time" legend in a borderless fieldset. Hours appear only for an hour or more; seconds only for short or uneven times. A range starts at its low end, and the dialog says so ("The recipe says 30–40 minutes, so this starts at 30 minutes."). The label is prefilled with the step's sentence, cut to about 48 characters. The buttons are "Cancel" and "Start timer". Errors (zero, over 24 hours, not a whole number) follow the dialog's error pattern.
- **The bar:** fixed to the bottom, full width, a solid `--color-surface` fill with a `1px --color-rule` line on top (the footer-style divider). It has no shadow, and its padding includes `env(safe-area-inset-bottom)`. The page's bottom padding and `scroll-padding` grow by the bar's height, so it never covers the end of a page or a focused element. It has `view-transition-name: timer-bar`, so it stays put between pages, and it isn't printed.
- **Each timer** shows its label in the heading face at 700 (two lines at most). On another page it also shows the recipe's title as a link back, in the label voice. The time left is in the heading face at `--step-4`, 800, with tabular figures, so it can be read from across the counter. The controls are secondary buttons: Pause/Resume, "+1 min", and Cancel. When the bar is narrow, the label and time share a line and the controls go below. When it's wide, everything sits on one line.
- **Paused** shows "Paused" under the clock in the label voice.
- **Done** fills the row with `--color-accent` and `--color-on-accent` text, and replaces the clock with the word "Done", so the state isn't shown by color alone. Its controls become "+1 min" (which restarts it with one minute) and "Dismiss", on a `--color-bg` fill with `--color-text` text that inverts on hover. On that fill the focus ring is drawn in `--color-on-accent`, because the dark-mode focus color is the accent itself. A finished timer beeps (Web Audio, no files) and vibrates for up to two minutes, and the tab title shows "0:00 Done: …" until it's dismissed or goes quiet.
- **Screen readers:** the clock is `role="timer"` and isn't announced as it counts down. Starting a timer and cancelling one are announced in a polite live region. A timer finishing is announced in an assertive one.

### Step-by-step mode

A recipe's steps one at a time, large, filling the screen (`StepByStep.astro`), for cooking from a phone across the counter. A secondary "Step by step" button opens it from the recipe tools row. The button only appears when the recipe has steps.

- **Finding steps** (`recipeSteps`, in the browser): each numbered-list item is a step, from the first numbered list up to the next heading as high as the one above it (so "Flavor variations" isn't more steps). Subheadings between the lists ("Make the crust") show above their steps, in the label voice, but only when there's more than one. A bold lead-in ("**Bake:**") becomes the step's title, in the heading face at `--step-3`, 800. A recipe without numbered lists uses the paragraphs after its ingredient checklist, broken between sentences into steps of about 200 characters.
- **Layout:** a `--color-bg` layer over the whole viewport (and real fullscreen where the browser allows it). The recipe title and a square close button sit at the top. Under them is a progress bar of square segments, one per step: reached segments in `--color-accent-strong`, the rest in `--color-accent-soft`. It's decoration, since the count says the same in words. The step is centered at `--step-2`, about 32ch wide, and scrolls on its own if it's long. At the bottom are "Back" (secondary), the count ("2 of 16") in the heading face, and "Next" (primary), which reads "Done" on the last step.
- **It sits under the cooking timer bar**, not in the top layer, so running timers stay visible and usable. Its end is padded by the bar's height. Durations in a step start timers as they do on the page. The page's `<main>` is inert while it's open.
- **Getting around:** the buttons, the left and right arrow keys, or swiping sideways. Escape or the close button returns focus to the "Step by step" button. Reopening picks up at the same step. The screen stays awake while it's open.
- **Screen readers:** it's a `role="dialog"` named by the recipe title. Each step is read out as it comes up, starting with "Step 2 of 16."

### Recipe at a glance

A tabular view of the recipe (`RecipeGlance.astro`), in a "Recipe at a glance" disclosure between the recipe tools and the recipe text, closed by default. Ingredients run down the left, and each step is a block spanning the ingredients that go into it.

- **No grid lines.** Cells are separated by 1.5px of `--color-bg` around each one. That's drawn as cell edges rather than `border-spacing`, so the sticky ingredient column covers what scrolls under it.
- **Ingredients and their bands:** the ingredient cell (body face, `--step--1`) and the band that runs on to the step that uses it are both `--color-surface`, so each row reads as one strip. A divided ingredient's portion is under it in `--color-text-muted`.
- **Steps:** the label is in the heading face, 700. Temperature, time and "after: preheat oven" are on their own lines below it, in `--color-text-muted`. The fill deepens with the step's depth, mixed in OKLab from `--color-surface` (30% `--color-accent-soft`) to `--color-accent-soft`.
- **Hands-off steps** (bake, chill, rest): a 135° hatch in `--color-pattern` over the fill, and the words "hands off", so the state isn't carried by the pattern alone.
- **Above the table:** total time, hands-on time and equipment as label-voice terms, and setup that takes no ingredients ("First: preheat oven to 350°F") as a line. **Below it:** a label-voice note that the recipe text wins if they disagree.
- **Durations** in the table are timer buttons, as in the recipe text. A timer's default label comes from the step's full instruction (`data-step-text`), not the cell's few words.
- **Scaling:** the recipe scaler scales the table's ingredient amounts and portions too, highlighted as in the list.
- **Small screens:** the table scrolls sideways in its own region, with the ingredient column sticky. While it's wider than its space, a label-voice hint above it says to scroll sideways. A container query narrows the columns below 30rem.
- **Print:** printed only when it's open.

Measured contrast (WCAG 2.x) for text on the step fills, from the lightest to the deepest tint:

| | Light | Dark |
|---|---|---|
| `--color-text` on fills | 16.4–15.5:1 | 14.1–11.9:1 |
| `--color-text-muted` on fills | 8.4–7.9:1 | 9.2–7.8:1 |
| `--color-text` / `-muted` on `--color-pattern` | 14.0 / 7.2:1 | 12.8 / 8.3:1 |

### Blockquotes, notes, and tips

`--color-surface` fill, `3px solid var(--color-accent-strong)` on the left, no radius, padding `--space-s`.

### Lists

Unordered lists use `list-style-type: square` with `::marker { color: var(--color-accent-strong); }`, the personal website's touch. Ordered steps use heading-face numerals as described under typography.

### Search (Pagefind)

Map Pagefind's variables to the tokens (this replaces the current Radix mapping in `Search.astro`):

```css
html:root {
  --pf-font: var(--font-body);
  --pf-text: var(--color-text);
  --pf-text-secondary: var(--color-text-muted);
  --pf-text-muted: var(--color-text-muted);
  --pf-background: var(--color-bg);
  --pf-border: var(--color-border); /* Pagefind uses this for the input; result cards are borderless below */
  --pf-border-focus: var(--color-focus);
  --pf-border-radius: 0;
  --pf-hover: var(--color-accent-soft);
  --pf-mark: var(--color-accent-strong);
  --pf-outline-focus: var(--color-focus);
  --pf-outline-width: 3px;
  --pf-shadow-sm: none;
  --pf-shadow-md: none;
  --pf-shadow-lg: none;
  --pf-skeleton: var(--color-surface);
  --pf-skeleton-shine: var(--color-accent-soft);
}
```

Pagefind also outlines its result cards with `--pf-border`. Override those to `border: none` and separate results with a `--color-surface` fill, so the input stays the only bordered element in the modal.

---

## Motion

Keep it minimal: only `scroll-behavior: smooth` and the disclosure open/close. Color changes on hover are instant. Respect `prefers-reduced-motion: reduce` by turning off smooth scrolling.

## Print

Recipes get printed, so print gets real styles (adapted from Innerhelm):

- White background and black text, ignoring the theme.
- Links print in black with the URL hidden.
- Hide the nav, search, keep-awake, step-by-step mode, copy ingredient list, reset checklist, theme toggle, "See also", tag chips, and the cooking timer bar. Duration buttons print as plain text.
- Show checkboxes as empty 2px squares so a printed recipe works as a checklist.
- Keep each `h2` with its list (`break-after: avoid-page`), and avoid breaking inside list items.

---

## Do / Don't

| Do | Don't |
|---|---|
| Use the accent as a **fill** with dark text on it | Put the light-mode accent on text or thin lines |
| Separate items with space and fills | Add borders or dividers between list items, cards, or buttons |
| Keep muted text at the `--color-text-muted` token (≥7:1) | Lower opacity to de-emphasize text |
| Mark done ingredients with a tint and strikethrough | Gray out done ingredients |
| Use square corners and flat fills | Add `border-radius`, shadows, or gradients |
| Use `gap` and the layout primitives | Hand-tune margins per component |

---

## Migration from the current theme

The site currently generates Radix scales from `#CC5500` (burnt orange) in `src/styles/theme.scss`. Suggested mapping for existing usages:

| Current | New |
|---|---|
| `--gray-1` | `--color-bg` |
| `--gray-3`, `--gray-4` | `--color-surface` |
| `--gray-5`, `--gray-6` | `--color-accent-soft` (hover) or `--color-surface` |
| `--gray-7`, `--gray-8` | Usually remove the border. Keep `--color-border` only for checkboxes and inputs. |
| `--gray-11` | `--color-text-muted` |
| `--gray-12` | `--color-text` |
| `--gray-contrast` | `--color-on-accent` |
| `--primary-8` (focus) | `--color-focus` |
| `--primary-9`, `--primary-10` (button fill) | `--color-accent` |
| `--primary-11` (links) | `--color-link` |
| `--primary-12` (link hover) | `--color-link-hover` |

Suggested order:

1. Add the tokens and fonts.
2. Swap `base.scss`.
3. Restyle the components (buttons, checklist, list rows, chips, details), removing borders as you go.
4. Update the Pagefind mapping.
5. Remove the Radix color generation and the `opacity: 0.8` metadata styles.
6. Add print styles.
7. Place `ThemeToggle` in the page chrome: the `NavBar` component puts it top right, across from the page's title or back button.
