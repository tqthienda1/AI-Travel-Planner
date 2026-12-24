# Place discovery and private visits

On 24 December 2026 (ICT), [the public museum page](https://ai-travel-planner-pa3-hcmus.onrender.com/dia-diem/p001) returned HTTP 200 and the museum name. [My places](https://ai-travel-planner-pa3-hcmus.onrender.com/da-di) returned 404. The new routes still need a public release and a signed-in check.

## Local evidence

On 24 December 2026, Chromium signed in through the production Next.js build on loopback with Fastify and PostgreSQL 17. The history interest stayed selected after a page reload. The browser opened the museum through a combined discovery query. A direct three-star request returned HTTP 403 before check-in. After [adding the museum to the wish list](66-wish.png), the traveler checked in and submitted each integer rating from one through five. The [detail page](66-review.png) and [visited map](66-journal.png) show the final rating and OpenStreetMap marker. These captures use a synthetic account.

- [Discovery](../../apps/web/tests/discovery.test.ts) combines museum, Quận 3, price level 2 and 10:00 local time. The [hours suite](../../apps/web/tests/places.test.ts) covers lunch breaks, overnight hours and holiday closures. Place details include description, credited photo, OpenStreetMap, menu prices and daily windows. The footer credits OpenStreetMap, Wikimedia and Open-Meteo.
- [API tests](../../apps/api/tests/visits.test.ts) exercise 150 complete candidates, unknown venues, wish lists, independent sessions, a forbidden pre-visit review and integer stars 1 through 5. The [eligibility test](../../apps/api/tests/candidate-eligibility.test.ts) retains incomplete source records while excluding them from prompts and suggestions.
- In disposable PostgreSQL 17, a verified fixture received a rejection before check-in, then stored a five-star review. A new connection returned five stars for the same account.

## Release check

Sign in and verify the account. Save interests in /chuyen-di and reload the group. Open /dia-diem/p001 and choose Muốn đi. Confirm it appears in /da-di. Check in, select stars and reopen the map. Select a visited place to see its marker. Verify a second account has an empty journal and cannot rate the first account's visit. Keep cookies and identities out of screenshots.

## Public recheck

On 24 December 2026 (ICT), the [version endpoint](https://ai-travel-planner-pa3-hcmus.onrender.com/version) returned f2f20d6883c44995ac8aba318c56ecb0a95cc998. Both the museum and [journal](https://ai-travel-planner-pa3-hcmus.onrender.com/da-di) returned HTTP 200. The museum matched a combined category, Quận 3, price level 2 and 10:00 filter and disappeared at 23:00. Its detail page showed menu prices, hours, an image and the address.

Two verified test sessions exercised the public API. Interests persisted across login. Before check-in, rating p001 returned HTTP 403 CHECK_IN. A wish survived a read, then check-in moved the place to the visited list. Ratings 1 through 5 succeeded in sequence. The second account could neither see the visit nor rate it. Chrome showed the museum and five stars after reloading the journal.

Chrome reported a connection reset inside the OpenStreetMap embed on both pages. The follow-up replaces the iframe with a centered marker over standard tiles using the [OpenStreetMap tile policy](https://operations.osmfoundation.org/policies/tiles/). To repeat, select the museum on the visited map and confirm that the street tiles, marker and attribution are visible. Check the same location on its detail page.
