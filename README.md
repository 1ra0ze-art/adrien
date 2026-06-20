# ADRIEN BUSINESS GROUP LTD — Stock Management System

A two-role web app for managing construction site stock: a **Stock Manager** page for recording stock movements, and an **Admin / CEO** page for oversight and approving item requests.

## How to open in VS Code

1. Extract this folder anywhere on your computer.
2. Open VS Code → `File` → `Open Workspace from File...` → select `ABG-StockSystem.code-workspace`.
   *(Or just `File` → `Open Folder...` and select this folder directly.)*
3. Install the recommended extensions when prompted (especially **Live Server**).
4. Right-click `index.html` → **"Open with Live Server"** (or click "Go Live" in the bottom-right status bar).
5. The site opens in your browser at `http://127.0.0.1:5500`.

> You can also just double-click `index.html` to open it directly in a browser — no server required, everything runs client-side.

## Demo accounts

| Role | Username | Password |
|------|----------|----------|
| Stock Manager | `manager` | `stock123` |
| Admin / CEO | `admin` | `admin999` |

## How it works

### Stock Manager page
- **What's In Stock** — live table of every item and its current quantity. Updates automatically.
- **Stock In** — add a new item or top up an existing one. Quantity updates instantly.
- **Stock Out** — remove/use items. Can't remove more than what's available. Quantity updates instantly.
- **What's Needed** — request new or additional items. Sent to admin for a decision and does **not** affect stock by itself.
- **Activity Log** — full history of everything the manager has recorded.

### Admin / CEO page
- **Dashboard** — total items, total units, low-stock alerts, pending requests, and recent activity at a glance.
- **Stock Levels** — full searchable inventory, grouped by category (Cement, Steel, Nails, etc.) or as a flat table.
- **Pending Requests** — give a green light to purchase, or deny.
  - **Give Green Light** → status becomes "Approved — Awaiting Purchase". Stock is **not** updated yet — the manager still needs to go and buy the item.
  - **Deny** → manager sees the denial (with optional reason), stock is unaffected.
- **All Activity** — complete log of every stock in/out and received request across the system.

### The approval → purchase → receive flow
1. Manager sends a request in **What's Needed**.
2. Admin reviews it and either **gives the green light** (approves) or **denies** it.
3. Once approved, the manager goes and purchases the item, then comes back to **What's Needed** and clicks **Mark as Received**.
4. Only at that point does the quantity get added to **What's In Stock** — this keeps the stock numbers honest and reflecting what's physically on site.

## Data storage

All data (stock items, activity log, requests) is saved in the browser's `localStorage`, so it persists between sessions on the same browser/computer. No backend or database setup needed.

## File structure

```
.
├── index.html              Main app (login + both pages)
├── css/
│   └── style.css           All styling
├── js/
│   └── app.js               All application logic
└── ABG-StockSystem.code-workspace
```
