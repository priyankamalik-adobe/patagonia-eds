# cards-product

Custom **cards** block. Purpose: Product tiles (image, colour swatches, product name link, price, optional badge) in a grid or a horizontal carousel.

## Authoring (Document Authoring)

Model: `standalone`

Single block table. Content: one row per product: cell 1 product image (optional badge text above it); cell 2 optional swatch list, product name link, price. A row with an image plus heading/text/buttons and the grid-image option renders as a wide promo tile.

## Layout

- Static grid (2 columns mobile, 4 desktop, 8px gutters): `grid`, `grid-N` and `alt`.
- Slider with prev/next arrows (bleeds to the viewport edge): no option, `grid-5`, `grid-6` (captured from Patagonia product sliders) and every other option.
- `grid-image`: category routing-tile slider (rows: image | linked heading + sub-links). 325px slides, 309px square photos with 8px radius; the photo links to the heading URL.

## Supported variations

| Variation | Option class |
| --- | --- |
| Grid | `grid` |
| Grid 2 | `grid-2` |
| Alt | `alt` |
| Grid 3 | `grid-3` |
| Grid 4 | `grid-4` |
| Light | `light` |
| Alt 2 | `alt-2` |
| Green | `green` |
| Alt 3 | `alt-3` |
| Grid 6 | `grid-6` |
| Grid 7 | `grid-7` |
| Grid 5 | `grid-5` |
| Grid 8 | `grid-8` |
| Alt 4 | `alt-4` |
| Grid 9 | `grid-9` |
| Grid 10 | `grid-10` |
| Grid Image | `grid-image` |

## Universal Editor fields

N/A (Document Authoring project)
