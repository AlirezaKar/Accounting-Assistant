# iOS / iPhone Accounting Assistant Web App (`ios-webapp/`)

A standalone **iOS Progressive Web App (PWA)** designed specifically for **iPhone Safari** & **iOS Home Screen** installation, located in its own separate folder (`ios-webapp/`).

## ✨ Key Features
- **Native-Feeling iOS UI/UX**:
  - Frosted glass bottom tab bar, floating `+` quick-add button, slide-up iOS bottom sheets, Dynamic Island & Safe Area Inset support, and smooth touch interactions.
- **Toman-First Accounting (`تومان`)**:
  - Live **Persian/English words preview (`حروفی`)** + Rial (`ریال`) equivalent as you type.
  - Quick multiplier chips (`× هزار`, `× میلیون`, `+100k`, `+500k`, `+1M`).
- **Persian (RTL `فارسی`) & English (LTR) + Dark / Light Mode**:
  - Defaults to Persian with Shamsi (Jalali) calendar (`۱۴۰۵/۰۷/۲۳`), switchable to English and Light/Dark themes with 1 tap in the top bar.
- **Toman ↔ World Currency & Gold Converter**:
  - Instant bi-directional conversion between **Toman** and **USD ($), EUR (€), GBP (£), TRY (₺), AED (د.إ), CAD (C$), JPY (¥), CNY (¥), and 18K Gold Gram**, with editable market rates (`نرخ روز بازار آزاد`) and 1-tap **"Record as Transaction"**.
- **100% Offline Support + Windows Backup Sync**:
  - Stores your data offline on your iPhone (`localStorage` + Service Worker cache) and supports 1-tap **JSON Backup Export/Import** that is 100% compatible with the `windows-desktop/` app!

---

## 📱 How to Use on Your iPhone (iOS)

### Option 1: Host on Your PC Over Wi-Fi & Add to iPhone Home Screen
1. Run the included server from the `ios-webapp` folder:
   ```bash
   cd ios-webapp
   python server.py
   ```
2. Open **Safari** on your iPhone using the Wi-Fi address printed in the terminal (e.g. `http://192.168.1.x:8080`).
3. Tap the **Share** button in Safari (square with upward arrow) and select **"Add to Home Screen" (`افزودن به صفحه اصلی`)**.
4. The app is now installed on your iPhone Home Screen with its own icon and works **100% offline** in full-screen native mode!

### Option 2: Free Static Hosting (GitHub Pages / Netlify / Vercel)
Because `ios-webapp/` is a self-contained static PWA (`index.html`, `manifest.json`, `sw.js`, `css/`, `js/`, `assets/`), you can also enable **GitHub Pages** on the `ios-webapp` folder and install it directly on your iPhone from your HTTPS GitHub Pages URL.
