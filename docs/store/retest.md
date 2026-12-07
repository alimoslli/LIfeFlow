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
8. **Today doesn't scroll**: on Today, drag up and down → nothing moves; the sky and the timeline stay full size. On Money or Settings, drag → only the content scrolls; the top bar and tabs stay put (they turn solid when content passes under them), and the screen doesn't stretch past its edges.
9. **The edges**: the top bar sits under the Dynamic Island and the clock, nothing hidden; the bottom tabs sit above the home bar. Turn the phone sideways on Money → nothing goes under the camera.
10. **The keyboard**: on Today tap the chat bar and type → the bar rides up with the keyboard, nothing hides behind it, and the screen doesn't zoom in.
11. **If merged** (the sign-up work): sign out, tap to create an account → you sign up and go straight into setup inside the app, with no waitlist page.

Only your phone can prove 8 to 10 (the real screen edges, the iPhone's own keyboard, and that the app tells the site it is the app); the cloud tests can't.

Send the App Store chat one message: the numbers that failed, with a screenshot each.
