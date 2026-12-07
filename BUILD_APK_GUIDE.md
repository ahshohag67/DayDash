# DayDash — APK বানানো ও আপডেট (Termux + GitHub)

App-er code: `www/` (শুধু এখানে বদলান) · Android wrapper: `android/` · Build: `.github/workflows/build-apk.yml`

## ⚠️ প্রথমবার — ডেটা বাঁচান (একবারই লাগবে)
আগের APK-র নাম `com.ahshohag.daydash.debug`, নতুনটার `com.ahshohag.daydash` — আলাদা app, তাই ডেটা নিজে থেকে আসবে না।
1. **পুরনো app** খুলুন → Settings → **Backup** → ফাইল Downloads-এ সেভ হবে।
2. নতুন APK install করুন → Settings → **Restore** → ওই ফাইল দিন।
3. সব ঠিক থাকলে পুরনো app uninstall করুন।
এরপর থেকে প্রতিটা নতুন APK **সরাসরি আগেরটার ওপর install** হবে, ডেটা থাকবে (একই signing key + বাড়তে থাকা version number)।

## Termux এ একবার setup
```
pkg update && pkg upgrade -y
pkg install git -y
git config --global user.name "ahshohag67"
git config --global user.email "আপনার-ইমেইল"
cd ~ && git clone https://github.com/ahshohag67/DayDash.git && cd DayDash
```
Push-এর সময় password চাইলে GitHub **Personal Access Token** দিন (GitHub → Settings → Developer settings → Tokens → repo permission)।

## নতুন zip এলে (আমার দেওয়া ফাইল) — আপডেট করার নিয়ম
```
termux-setup-storage              # একবার
cd ~/DayDash
cp ~/storage/downloads/DayDash-v1.2.zip ~/
unzip -o ~/DayDash-v1.2.zip -d ~/DayDash-new
cp -r ~/DayDash-new/. ~/DayDash/      # পুরনো ফাইলের ওপর বসবে
rm -rf ~/DayDash-new ~/DayDash-v1.2.zip
git add -A
git commit -m "DayDash v1.2: fixes + real notifications"
git push
```
(zip খুললে যদি একটা ফোল্ডারের ভেতরে ফাইল থাকে, `cp -r ~/DayDash-new/ফোল্ডারের-নাম/. ~/DayDash/` দিন।)

## APK নামানো
1. GitHub → repo → **Actions** → সবচেয়ে ওপরের run (সবুজ ✓ হলে) → নিচে **Artifacts → DayDash-APK**।
2. zip খুলে `app-release.apk` install করুন ("Unknown sources" allow করতে হতে পারে)।
3. লাল ✗ হলে run খুলে লাল step-এর লেখা আমাকে পাঠান — আমি ঠিক করে দেব।

## Notification চালু করা
App → Settings → **Phone notifications** → **Allow** (Android 13+ এ প্রশ্ন আসবে) → **Send test**।
- ফোন সব রিমাইন্ডার (কাজ, ইভেন্ট, অভ্যাস) আগে থেকে জমা রাখে — app বন্ধ থাকলেও বাজবে।
- app শেষবার খোলার পর থেকে **১৪ দিন** পর্যন্ত জমা থাকে; তাই অন্তত ২ সপ্তাহে একবার app খুলুন।
- Xiaomi/Oppo/Vivo/Realme/Samsung-এ **Battery settings** বাটনে গিয়ে DayDash → *Unrestricted / No restrictions* দিন, না হলে ফোন app মেরে ফেলে alarm আটকাতে পারে।
- Android 12+ এ "Alarms & reminders" অনুমতি থাকলে ঠিক সময়ে বাজে; না থাকলে কয়েক মিনিট দেরি হতে পারে।

## Signing key নিয়ে
`android/keystore/daydash.jks` — এই ফাইল **কখনো মুছবেন না/বদলাবেন না**, নইলে আপডেট install হবে না। Repo public হলে অন্য কেউ এই key দিয়ে সই করতে পারে; ব্যক্তিগত ব্যবহারের জন্য ঠিক আছে, তবে repo **Private** রাখাই ভালো।

## PC তে (Android Studio)
`www/*` কপি করুন `android/app/src/main/assets/public/`-এ, `android/` খুলে Build → Build APK(s)।
