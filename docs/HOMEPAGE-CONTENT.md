# Public homepage content and image sources

Source: `Daksinatechnofab.pdf`, supplied by the owner. Read all 20 pages.

The homepage is `/`; ERP access remains `/login`. Its red/charcoal branding,
logo and system typography match the internal application. Styles are scoped
to the public homepage. No authentication or business permissions were changed.

## Source mapping

| Website content | Brochure page |
| --- | --- |
| Industrial cover image, 14 years of expertise | 1 |
| Workforce of 300+, turnkey scope, 250 MT/month capacity | 2 |
| Company commitment (not a customer quotation) | 3 |
| Bannari Amman Sugars, Mysore: 48.5 TPH boiler | 5 |
| MRF Perambalur: 2 x 35 TPH boiler erection | 6 |
| MRF Arakkonam: coal handling | 7 |
| Ansell utility piping and insulation | 10 |
| MRF ESP / fire protection experience | 11, 14 |
| Mettur workshop image and production capacity | 16 |
| Saint-Gobain Perundurai partnership | 17 |
| Client marks | 19 |
| Address, email and both phone numbers | 20 |

All 58 unique-per-page raster images were extracted to `public/company/originals`.
Vector client marks were rendered from their original PDF page coordinates.
Five selected photographs have WebP derivatives. The MRF page-6 image has a
negative Y transform in the PDF, so its web export is vertically flipped to
match the displayed brochure. The original file remains unmodified.

Extraction: `python scripts/extract-company-profile.py` (requires PyMuPDF).
Web derivatives and downloadable profile: `node scripts/prepare-homepage-assets.mjs`.
The extraction inventory, text and page previews are in `artifacts/company-profile`.

## Client stories / testimonials

The owner explicitly approved using project highlights until approved customer
quotes are supplied. The page labels these as project highlights, not customer
testimonials. No people, quotes, star ratings or endorsements were invented.
Replace/extend these cards when approved quotations and attribution are available.

## Enquiry behavior

The form saves validated enquiries in PostgreSQL and shows a receipt reference.
Administrators read entries under Website Enquiries, record internal notes,
and track New, Contacted, Quoted, Won and Closed statuses with actor/time history.
It does not send automatic emails; admins reply using the visitor's email link.
Direct phone and email links are also provided.

## Browser verification

`node scripts/check-homepage.mjs` tests the public root, images, PDF download,
project details, enquiry submission UI (mock API), mobile navigation and horizontal overflow
at 320, 390, 768 and 1440 pixels. Override `HOMEPAGE_TEST_URL` for the live site
and `PLAYWRIGHT_CHROMIUM_EXECUTABLE` for a different installed Chromium.
