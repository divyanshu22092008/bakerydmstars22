# DM Stars Cake Website

Node.js + Express + MongoDB. Frontend plain HTML/CSS/JS (koi build step nahi).

## Chalayein (Node 20+ chahiye)
```bash
npm install
npm run demo      # MongoDB install kiye bina; pehli baar MongoDB download hoga (internet chahiye)
```
Browser me: http://localhost:3000

Demo logins (password `demo1234`): `customer@demo.com`, `bakery1@demo.com`, `bakery2@demo.com`.
Demo bakeries New Delhi me hain, isliye delivery location unke 25 km ke andar lagayein.
Demo data har restart par reset hota hai.

## Asli database ke saath
1. MongoDB (local ya Atlas) lein, `.env.example` ko `.env` naam se copy karke values bharein.
2. `npm start`

## Tracking kaise test karein
Do alag browsers (ya ek normal + ek private window) me customer aur bakery login karein.
Customer order kare → bakery status aage badhaye → "Raaste me" par **Demo delivery** ya **Live GPS share** dabaye → customer ke map par 🛵 chalega.
Live GPS ke liye phone par HTTPS zaroori hai.

## Bakery approval
`.env` me `REQUIRE_APPROVAL=true` karein to nayi bakery chhupi rahegi. Approve: MongoDB me `db.users.updateOne({email:"x@y.com"},{$set:{approved:true}})`

## Security (jo laga hai)
bcrypt password hashing, HttpOnly + SameSite cookie, origin check (CSRF), Helmet CSP, rate limiting,
strict input validation (NoSQL injection), output escaping (XSS), role aur ownership checks, server side price.

## Live karne se pehle (abhi nahi hai)
Email/OTP verification, password reset, FSSAI/GSTIN ki asli verification, online payment, privacy policy,
HTTPS + `NODE_ENV=production` + strong `JWT_SECRET`, paid map tile provider (zyada traffic par).
ETA seedhi doori se andaaza hai, road route nahi. Live tracking ek server instance ke liye hai.

## Folder
`server.js` start · `create-app.js` API · `models.js` database · `seed.js` demo data · `public/` website · `test/` tests · `PROMPT.md` project prompt
