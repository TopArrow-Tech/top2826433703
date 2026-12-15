# Store listing copy (revised 2026-12-11)

The review noted that the earlier copy promised "scan a table QR code", but the app actually runs **locally on one machine**: it binds `127.0.0.1` only, ships no QR generation or display code, and the admin only offers "copy ordering link". The copy below matches what the app really does. Do not use "scan" or "QR code" in the listing.

## One-line intro (Chinese)

本机点餐与门店管理：在一台电脑上按桌台开单，后台管菜品、订单、桌台，打印小票、导出订单。

## One-line intro (English)

A local desktop app for restaurant ordering and store management: take orders by table on one computer, manage dishes, orders and tables, print receipts and export orders.

## Full description (English)

DianCaiBao is a desktop ordering and store-management app that runs entirely on one computer, bringing "customer orders" and "kitchen tickets plus front-desk checkout" into the same machine. It suits small restaurants, private kitchens and fast-food counters that do not need the cloud and just want their orders managed quietly.

The app does not go online, does not upload data, and contains no ads or analytics. All data lives in the local application data directory; delete that directory to return to a fresh state.

**Main features**
- Customer ordering: enter by table, categories on the left and dishes on the right, with search; dishes with size, spiciness or flavour options open a picker, simple dishes are one tap to add
- Cart: tap the total bar to see the selected dishes, adjust quantities or remove a whole line
- Ordering and add-ons: submitting creates an order and opens its detail page; ordering again at the same table is attached to the parent order and marked as an add-on
- Dashboard: revenue today, order count today, pending, in progress, table status, best sellers today, recent orders
- Order flow: pending → accepted → preparing → served → paid, forward-only, illegal transitions are rejected
- Returns and checkout: return individual dishes with refund amount and reason; a table's parent order and add-ons are settled together, payment is booked on the parent order, and the table is released automatically
- Receipt printing: 58mm receipt layout printed straight from the browser, showing shop name, order number, table, dishes, options, notes, total and amount paid
- Order export: export to Excel by date and status for reconciliation
- Dish management: create, edit, publish or hide, sold-out, single or dual sizes, image upload, bulk price change by category, paginated list
- Categories and tables: reorder categories; add, edit and delete tables, copy a table's ordering link, mark a table free
- Roles and audit trail: owner, manager and staff with different permissions; price changes, returns, checkout and exports are written to an audit log visible to the owner only
- Starter data: 62 dishes, 9 categories and 8 tables included as a demo, ready to be replaced with your own menu

**How it is used**

Both the customer view and the admin view open on the same computer: the customer view starts from "Start ordering" on the home page and picks a table by tapping its card; the admin logs in with a store account. The tables page in the admin can copy a table's ordering link, which opens on that same machine and lands directly on that table.

**Not included**

No delivery-platform integration, no online payment, no cloud sync and no multi-store chain support. No table QR codes are generated, and no LAN port is exposed, so a phone cannot reach the service running on this computer.

**Privacy and network**

Fully offline: no server connections, no data collection, no analytics and no ads. It listens on `127.0.0.1` only, is not reachable from the internet or the local network, and makes no outbound requests.