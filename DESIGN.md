# RAM TECH — Design System & Professional Refresh Plan

## Scope and safety boundaries

- Project: RAM TECH / رام‌تک storefront.
- Production URL inspected: https://ramtak.ir/
- Source repository: https://github.com/raminjavaherkaleybar/computer-mohammadi-store
- Target stack: existing static HTML, CSS and JavaScript storefront, published from the `main` branch.
- This document is scoped only to this repository. Do not modify the Ramin Javaher jewelry / Ram Online repositories or their Supabase projects.
- Preserve current ordering, cart recovery, favorites, product comparison, product detail pages, tracking, admin workflows, Supabase integration, Rubika notifications and PWA behavior.

## Capture and evidence

- Live capture date: 2026-12-11.
- Firecrawl scrape status: HTTP 200.
- Captured formats: `branding`, `markdown`, `screenshot`; full-page screenshot was requested.
- Screenshot asset was returned by the capture service but its pixels could not be inspected in this session. Layout observations below therefore rely on page text/HTML and repository CSS, not claims of pixel-level screenshot review.
- CSS sources inspected in the repository:
  - `assets/ramtech-signature-atelier-theme.css`
  - `assets/ramtech-signature-atelier-visible-v2.css`
  - `assets/ramtech-final-canvas-override.css`
  - `assets/ramtech-unified-typography.css`
  - `assets/ramtech-compact-header-filters-v1.css`
- Homepage content observed includes install/PWA prompt, compact header and navigation, hero/showcase slides, search and filters, trust/service highlights, category cards, featured/new products, product catalog, shipping/payment guidance, customer support and footer.
- The scraped homepage exposed a discrepancy: one search/filter area reported zero matching products while the main catalog reported ten products. Treat this as a verification task, not yet as proof of a data defect; dynamic rendering and scrape timing may affect the text snapshot.

## Brand direction

The existing approved direction is premium technology retail with dark navy/charcoal surfaces, champagne gold and silver accents. Keep this identity; do not introduce a dominant blue palette or replace the existing RAM TECH logo.

### Tokens

| Role | Current evidence | Value |
|---|---|---|
| Canvas | CSS custom property | `#080d15` |
| Panel | CSS custom property | `#111b29` |
| Raised panel | CSS custom property | `#172536` |
| Gold | CSS custom property | `#d7b978` |
| Bright gold | CSS custom property | `#f2dfb4` |
| Silver | CSS custom property | `#dce4ed` |
| Main text | CSS custom property | `#f2f4f7` |
| Muted text | CSS custom property | `#aab7c6` |
| Border | CSS custom property | `rgba(213,184,125,.25)` |
| Font | CSS custom property | Vazirmatn, IRANSansX, Segoe UI, Tahoma, sans-serif |
| Radius | CSS custom property | 19px |
| Shadow | CSS custom property | `0 18px 42px rgba(0,0,0,.32)` |

Firecrawl's automated branding extraction separately reported primary `#6B7584`, secondary `#101A27`, accent `#B38A3E`, background `#080D15`, and primary text `#FFFFFF`. Treat these as automated page-level extraction; the explicit CSS custom properties above are the stronger implementation source for the current signature theme. The difference between extracted and authored tokens should be reconciled only after a full cascade review.

### Typography

- Primary family: Vazirmatn.
- Fallbacks: IRANSansX, Segoe UI, Tahoma, sans-serif.
- Body: 15px desktop / 14px small screens; body line-height 1.85.
- Headings: fluid sizes, with H1 25–34px and H2 21–28px on larger screens.
- Product titles: 15px desktop, 14px at narrow mobile widths.
- Maintain Persian RTL direction and readable line lengths.

### Component language

- Header: compact dark surface, gold hairline, existing logo, clear cart/favorites/guide actions.
- Navigation: muted silver text; gold hover/focus treatment.
- Primary action: gold gradient with dark text and strong contrast.
- Secondary action: dark raised panel with gold outline.
- Search and filter controls: dark inset fields, clear labels, visible focus ring.
- Product/category cards: dark raised panels, subtle gold borders, restrained shadows, real product photography on neutral/dark image surfaces.
- Featured/hero areas: dark navy base with restrained gold highlight; avoid competing gradients and excessive decoration.
- Footer: dark surface with gold links and clear support/order information.

## Existing CSS cascade: risk to resolve

The page currently links several broad, overlapping theme layers. In particular, the signature theme, visible-v2 theme and final-canvas override all redefine body, header, cards, controls and footer. The compact-header stylesheet then changes the header and catalog filter geometry again. Many declarations use `!important`.

This layered cascade can make later visual fixes unpredictable and increase regression risk. Do not remove files blindly. First inventory selector overlap and compare computed results; then consolidate only proven duplicate declarations into one documented source of truth while preserving the intended current appearance.

## Responsive requirements

- Keep the compact header readable at 360px width and above; prevent logo and action controls from colliding.
- Filters: four columns on desktop and two columns on mobile as currently specified; verify labels and controls do not clip.
- Product grid: preserve consistent image aspect ratio and card actions; favorite, compare and stock indicators must not overlap.
- Touch targets should remain comfortably usable; keyboard focus must remain visible.
- Verify at minimum 360px, 390px, 768px, 1024px and 1440px widths.
- Check portrait and landscape mobile states; desktop capture alone does not establish mobile correctness.

## Image and asset policy

- Keep the existing logo at `/assets/ram-tech-logo.svg` and favicon at `/assets/ram-tech-app-icon.svg`.
- Prefer repository-hosted product and banner assets for reliability and predictable loading.
- The homepage snapshot references product imagery from multiple third-party image hosts. Inventory these references before changing them; do not replace an image unless the replacement is verified to depict the correct product.
- Give all meaningful images descriptive Persian alt text and explicit width/height or aspect ratio to reduce layout shift.
- Do not add stock/demo imagery or fabricated product claims.

## Prioritized implementation and QA plan

1. **Baseline and regression map** — record current homepage, product page, cart, order tracking, admin, PWA and mobile behavior before changing styles.
2. **Catalog consistency** — trace why the quick filter snapshot showed zero results while the main catalog showed ten; inspect the actual DOM, data loading lifecycle and filter initialization.
3. **CSS cascade cleanup** — map duplicated selectors and load order; consolidate only safe duplicates without changing the approved dark/gold/silver visual identity.
4. **Responsive polish** — validate header, filters, product cards, product detail, cart drawer and checkout at the viewport widths above.
5. **Accessibility** — verify semantic headings, input labels, keyboard navigation, visible focus, image alt text, contrast and reduced-motion behavior.
6. **Performance** — measure real browser traces when a DevTools performance tool is available; inspect image sizes, external origins, render-blocking assets, caching and script loading. Do not claim Core Web Vitals scores without measurement.
7. **SEO and structured data** — audit canonical URLs, titles, descriptions, headings, image alt text, internal links, sitemap, robots directives and product structured data; retain accurate prices and stock only.
8. **Functional regression** — test search, filters, compare, favorites, add/remove cart, cart recovery, product detail, order submission, tracking, receipt/admin paths and PWA install/update behavior.
9. **Release discipline** — implement on a dedicated branch, review the diff, test preview, then merge/publish only after verification. Do not alter production data or real inventory as part of visual design work.

## Not yet verified

- Screenshot pixels and actual computed layout at desktop/mobile viewports.
- Browser performance trace, Core Web Vitals and network waterfall; DevTools performance tools were not available in this session.
- Actual interactive catalog state after JavaScript hydration.
- Accessibility tree and keyboard-only interaction.
- Real purchase and admin regression tests.

## 2026-12-11 follow-up: audit and catalog hydration fix

- Second OpenSEO audit completed: 36 of 36 pages crawled successfully.
- The homepage and indexable product/category/support/policy pages returned HTTP 200, had one H1, and had meta descriptions. The audited product images had no missing alt text.
- Seven missing descriptions were reported on utility/admin pages that are already marked `noindex,nofollow`; these are not prioritized as search landing pages.
- One multiple-H1 warning was reported on `store-tools.html`, which is also intentionally `noindex`; retain this as a low-priority semantic cleanup item rather than changing its indexing policy.
- Eleven canonicalization notices are expected for `index.html` and product query URLs that point to their preferred canonical URLs; review only if the product URL strategy changes.
- Lighthouse was not run in this audit, so no performance, accessibility or Core Web Vitals scores are claimed.
- Catalog filter lifecycle fix committed on this branch in `assets/ramtech-stage12-catalog.js`: newly inserted product cards are detected after asynchronous catalog hydration, assigned a stable original order, and filters/sort/count are re-applied. The observer ignores moves of already-known cards to avoid a mutation loop.
- Verification still required in a real browser: load the preview with delayed product data, check the count after hydration, test price/stock/sort/reset, and confirm no repeated observer loop. No CI workflow was configured for the commit and no production deployment was performed.
