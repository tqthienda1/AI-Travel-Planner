# Place discovery and private visits

On 24 December 2026 (ICT), [the public museum page](https://ai-travel-planner-pa3-hcmus.onrender.com/dia-diem/p001) returned HTTP 200 and the museum name. [My places](https://ai-travel-planner-pa3-hcmus.onrender.com/da-di) returned 404. The new routes still need a public release and a signed-in check.

## Local evidence

- [Discovery](../../apps/web/tests/discovery.test.ts) combines museum, Quận 3, price level 2 and 10:00 local time. The [hours suite](../../apps/web/tests/places.test.ts) covers lunch breaks, overnight hours and holiday closures. Place details include description, credited photo, OpenStreetMap, menu prices and daily windows. The footer credits OpenStreetMap, Wikimedia and Open-Meteo.
- [API tests](../../apps/api/tests/visits.test.ts) exercise 150 complete candidates, unknown venues, wish lists, independent sessions, a forbidden pre-visit review and integer stars 1 through 5. The [eligibility test](../../apps/api/tests/candidate-eligibility.test.ts) retains incomplete source records while excluding them from prompts and suggestions.
- In disposable PostgreSQL 17, a verified fixture received a rejection before check-in, then stored a five-star review. A new connection returned five stars for the same account.

## Release check

Sign in and verify the account. Save interests in /chuyen-di and reload the group. Open /dia-diem/p001 and choose Muốn đi. Confirm it appears in /da-di. Check in, select stars and reopen the map. Select a visited place to see its marker. Verify a second account has an empty journal and cannot rate the first account's visit. Keep cookies and identities out of screenshots.
