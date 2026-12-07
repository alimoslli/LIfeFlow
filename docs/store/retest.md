# Retest on the iPhone (one screen)

**1. Rebuild** (Terminal, then Xcode):
```
cd ~/Skylings-build && git checkout main && git pull && npm ci && CAP_SERVER_URL=https://lifeflowweb.com npx cap sync ios && open ios/App/App.xcworkspace
```
In Xcode: pick **Ali's iPhone** at the top, Product › **Clean Build Folder**, then **▶ Run**.

**2. Check, in order** (each line: what you do → what you should see):
1. Sign out, close the app fully, open it → the **sign-in screen**, not the website (no "Join the waitlist", no five skylings).
2. Sign in with email → **Today**. Press firmly on a button → no website preview pops up.
3. Tap **Google** (with your account) → a clear message that two-step accounts use email or a passkey (not "didn't work").
4. **Health** page → one-tap **Connect Apple Health**; steps show.
5. **Settings › Notifications** → your phone is listed as **"iPhone app"** under Devices. "Send test" says iPhone notifications aren't available yet until the APNs key is added (owner list, item 2); after that, a test arrives.
6. **Widget**: open Today, wait 10 seconds, go home, remove the Skylings widget and add it again (long-press empty space › + › Skylings) → it shows your **next thing**.
7. **Face ID**: on the sign-in screen tap Sign in with Face ID → the passkey sheet appears. If nothing appears, check iPhone Settings › Passwords › search "lifeflow": no passkey there means none was ever made (make one in Settings › Security on the website).
8. If LF Main's fixes have landed: **Today doesn't scroll** and the top bar stays put on every page; a new person can **sign up inside the app** with no waitlist page.

Send the App Store chat one message: the numbers that failed, with a screenshot each.
