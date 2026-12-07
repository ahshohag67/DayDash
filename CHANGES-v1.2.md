# DayDash v1.2 — কী বদলেছে

**Design**: সব card/input/button গোল (Settings-এর কাজের সময় বক্স, Trash-এর খালি card ঠিক); ছোট button-এর tap size বড়।
**Task add**: Quick add-এ Today/Tomorrow/Next week, Priority, Project। পুরো form এখন ভাগ করা: কখন → Priority → ভাঁজ-করা অংশ (Repeat ও Reminder · Organise · Notes · Checklist ও Subtask · Time) — প্রতিটার হেডারে ছোট সারাংশ; Save সবসময় নিচে; Delete/Duplicate "More actions"-এ।
**Notification**: Android-এ আসল notification (alarm), app বন্ধ থাকলেও; reboot-এর পর আবার সেট; ট্যাপ করলে ঠিক পেজ খোলে; Settings-এ Allow / Test / Battery বাটন।
**Build**: ফিক্সড signing key, `com.ahshohag.daydash` id, versionCode GitHub run number থেকে বাড়ে, Release APK।
**Tests**: পুরনো সব suite + নতুন native-browser (bridge) পাস। 
**টেস্ট করা যায়নি**: আসল ফোনে alarm/notification, GitHub-এ Gradle build (এখানে Android SDK নেই), আসল Google Fonts।
