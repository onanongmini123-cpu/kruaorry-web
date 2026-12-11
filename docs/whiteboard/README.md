# ไวท์บอร์ดครู (/whiteboard) — รอบ 1

- Page: `src/app/whiteboard/` (+ `src/app/en/whiteboard/`). Static (○): no session check on the server. The browser asks Supabase whether the visitor is signed in, then swaps the guest intro for the board.
- Logic: `src/lib/whiteboard/` — `model` (shares of the paper, fit-on-paper-change, safe loading), `templates`, `stamps`, `seed`, `storage` (localStorage `ka-wb-v1:<userId>`, pictures in IndexedDB), `export` (PNG/print), `gating`, `text` (TH/EN).
- Data stays in the browser. No database, no migration, no API while drawing.
- `WHITEBOARD_GATING` (gating.ts) is `false`. With it on, free accounts get 3 pages, 4 templates per tab, and the logo when saving or printing. Teacher Pro gets everything with no logo.
- `?wbdemo=1` opens the board without signing in, only when `NEXT_PUBLIC_WB_DEMO=1` (every build except Vercel production) and never on kruaorry.com.

## Differences from prototype v4.7
- A3 pictures use the same pixels as A4 at 300 dpi (2480×3508 / 3508×2480, about 212 dpi). Phones cannot make a canvas the size of A3 at 300 dpi. Printing still sets `@page size: A3`.
- 16:9 prints on A4 landscape.
- Printing a page with answer covers asks first. "ซ่อนคำตอบ" prints a white dashed box where each cover is (a worksheet). "เปิดคำตอบ" prints the answers.
- Templates on a saved picture use the system Thai font; letters and text use Sarabun.
- Extras: Ctrl/Cmd+Z undo, Ctrl+Y redo. On a phone the page scrolls back to the board after inserting.
- The logo is on when gating is off. Only Teacher Pro, with gating on, removes it.
