# Khaosok River Hills Resort – website (phase 1)

Static bilingual (English / ไทย) site. No server, no online payment – bookings are **requests** via email (mailto) or LINE.

**Build:** `node build.js` → output in `dist/` (Node 18+, no dependencies).
**Preview:** `cd dist && python3 -m http.server 8080` then open http://localhost:8080
**Cloudflare Pages:** Build command `node build.js`, Build output directory `dist`.

Room rates are on request (live prices on Booking.com or via WhatsApp). Tour and listed transfer prices, plus WhatsApp numbers, are from the resort’s current list. Edit `content/settings.json` and each `info.json`.

---
## English – how to manage photos and items (no coding needed)

Every room type, tour and transfer is one folder:
```
content/rooms/01-double-room/info.json   ← text & price (EN + TH)
content/rooms/01-double-room/photos/     ← put photos here
content/tours/...      content/transfers/...
content/settings.json  ← phone, LINE ID, LINE link, email
```
- **Add photos:** copy .jpg / .png / .webp files into the item's `photos` folder. They are shown in file-name order (name them `1.jpg`, `2.jpg`… to control order; the first is the main photo).
- **Replace a photo:** delete the old file, add the new one.
- **Remove a photo:** delete the file. Delete the sample `1-placeholder.svg` once you add real photos.
- **Add a new room/tour/transfer:** copy an existing folder, rename it (e.g. `03-garden-room`), edit `info.json`, put photos in `photos/`.
- **Hide an item:** add `"hidden": true` in its `info.json`, or delete the folder.
- `"order"` controls the display order. Keep both `"en"` and `"th"` text.
- After changes, commit/upload to GitHub – Cloudflare Pages rebuilds automatically.
- If the build fails, a JSON file has a typo (missing comma or quote); the error message names the file.

---
## ภาษาไทย – วิธีจัดการรูปภาพและข้อมูล (ไม่ต้องแก้โค้ด)

ห้องพัก ทัวร์ และรถรับส่ง แต่ละรายการคือ 1 โฟลเดอร์:
- `info.json` = ชื่อ คำอธิบาย ราคา (มีทั้ง "en" ภาษาอังกฤษ และ "th" ภาษาไทย)
- โฟลเดอร์ `photos` = รูปภาพของรายการนั้น
- `content/settings.json` = เบอร์โทร ไลน์ไอดี ลิงก์ไลน์ อีเมล

**เพิ่มรูป:** คัดลอกไฟล์ .jpg / .png / .webp ไปไว้ในโฟลเดอร์ `photos` ของรายการนั้น รูปจะเรียงตามชื่อไฟล์ (ตั้งชื่อ `1.jpg`, `2.jpg` … รูปแรกคือรูปหลัก)
**เปลี่ยนรูป:** ลบไฟล์เก่า แล้วใส่ไฟล์ใหม่
**ลบรูป:** ลบไฟล์ออก (เมื่อมีรูปจริงแล้ว ให้ลบไฟล์ตัวอย่าง `1-placeholder.svg`)
**เพิ่มห้อง/ทัวร์/รถรับส่งใหม่:** คัดลอกโฟลเดอร์เดิม เปลี่ยนชื่อ (เช่น `03-garden-room`) แก้ไข `info.json` แล้วใส่รูปใน `photos`
**ซ่อนรายการ:** ใส่ `"hidden": true` ใน `info.json` หรือลบโฟลเดอร์ทิ้ง
`"order"` คือลำดับการแสดงผล กรุณาใส่ข้อความทั้ง "en" และ "th"
เมื่อแก้ไขเสร็จ อัปโหลดขึ้น GitHub แล้ว Cloudflare Pages จะสร้างเว็บใหม่ให้อัตโนมัติ
ถ้าสร้างเว็บไม่สำเร็จ แปลว่าไฟล์ JSON พิมพ์ผิด (เช่น ลืมเครื่องหมาย , หรือ ") ข้อความแจ้งเตือนจะบอกชื่อไฟล์

⚠ ราคา เบอร์โทร ไลน์ไอดี และอีเมลทั้งหมดเป็น **ข้อมูลตัวอย่าง** กรุณาแก้ไขเป็นข้อมูลจริง

---
## Check-in bar and booking summary (new)

Every page has a **check-in bar** (check-in, check-out, guests, nights) and a **live booking summary** (sticky on the right on desktop; on mobile a bottom bar with the total and a "View summary" link). Visitors add a room, tours and transfers with the buttons on the cards. Choices are kept in the browser (localStorage key `bk1`) and fed into the WhatsApp / email message on the booking page.

Prices come from a `"pricing"` block in each `info.json` (optional; no block = shown as "price on request" and left out of the total):
- Room: `"pricing": {"per_night": 2500}` → total = per_night × nights.
- Tour, same price for everyone: `"pricing": {"per": "person", "price": 1800}`
- Tour, price depends on group size: `"pricing": {"per": "person", "tiers": [{"min": 1, "price": 3200}, {"min": 2, "price": 2500}]}`
- Tour with separate prices: `"pricing": {"roles": {"adult": 2500, "child": 1800}}` (roles: adult, child, rider, passenger)
- Transfer priced by destination: `"pricing": {"per": "person", "options_from": "shared_phuket"}` (uses the rows in `content/transport.json`).


### Room prices by date (seasonal)

Room prices are per room, per night, for 2 guests, in THB. `"per_night"` can be a plain number (same price every night) or a list of date ranges:
```
"pricing": {"per_night": [
  {"until": "2026-12-31", "price": 3500},
  {"from": "2027-01-01", "price": 2790}
], "guests": 2}
```
A range can have `"from"`, `"until"` or both (both inclusive). The room total adds up the price of each night of the stay, so a stay from 30 Dec 2026 to 2 Jan 2027 is 2 nights at the December price plus 1 night at the January price. The summary shows that breakdown when a stay crosses seasons. A night that no range covers is shown as "price on request". Room cards show both season prices. To change a price, edit the numbers in `content/rooms/<room>/info.json` (also keep the `"price"` text in sync, it is used in the booking form). Prices on the website may differ from Booking.com and are confirmed when booking.


### Booking flow (update)

- The check-in bar is sticky at the top on screens 900px and wider. The booking summary sits on the right on every page from 900px up (rooms, tours, tour details, transfers, booking and the home page lists). Its item list scrolls inside the panel, while the totals and the **Request this booking** button stay pinned at the bottom, so the total is always visible. Under 900px a bottom bar shows the total and **Review & request**, which opens the summary as a sheet.
- Each card has one main button (Select this room / Add to my trip). Tours also have a small Details link. There is no per-card "Request this" any more: the only checkout is **Request this booking** in the summary, which opens a short form (name, phone, notes) with WhatsApp / email / LINE buttons. The same form is on booking.html.
- Shared van (Phuket): pick the destination from the dropdown on the card, or press Add on a row of the price table on the transfers page.
- Tours page has category chips at the top for quick jumping.
