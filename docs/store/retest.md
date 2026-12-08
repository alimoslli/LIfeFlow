# Retest on the iPhone (one screen)

**1. Rebuild** (Terminal, then Xcode):
```
cd ~/Skylings-build && git checkout -- . && git checkout main && git pull && npm ci && CAP_SERVER_URL=https://lifeflowweb.com npx cap sync ios && open ios/App/App.xcworkspace
```
In Xcode: pick **Ali's iPhone** at the top, Product › **Clean Build Folder**, then **▶ Run**.

**2. Check, in the order you meet things** (what you do → what you should see):

*Opening*
1. Sign out, close the app fully, open it → the **sign-in screen**: Apple, Face ID, Google, then email. No website, no "Join the waitlist", no Home Screen ask.

*A new person* (use a fresh email you can read)
2. Create an account from the sign-in screen → straight into **setup inside the app**; no waitlist page, no plan or price.
3. Go through setup → each step fits the screen with nothing to scroll; typing in a box doesn't zoom the screen.
4. At the end it asks about notifications → it's the **iPhone's own dialog**; tap Allow.

*Your own account* (sign out, sign in with email)
5. **Today** → drag up and down: nothing moves, the sky and timeline stay full size.
6. **Money** and **To-dos** → only the content scrolls; the top bar and tabs stay put, and nothing stretches past the edges.
7. On Today, tap the chat bar and type → the bar rides up with the keyboard and nothing hides behind it.
8. Press firmly on a button → no website preview.
9. **Google** → a clear message that two-step accounts use email or a passkey.
10. **Health** → one-tap Connect Apple Health; steps show.
11. **Settings › Notifications** → your phone is listed as **"iPhone app"**; "Send test" → a notification **arrives on the phone**. "Widget on this phone" is listed too.
11b. **After a password change**: Settings › Security, change your password in the app, then Settings › Notifications › **Send test** right away → it still arrives on this phone.
12. **Widgets (new)**: open Today and wait 30 seconds (it draws the wheel pictures). Go home, remove the old Skylings widget, then add the new ones (long-press empty space › + › Skylings): **small, medium and large**.
    - They show **your real wheel** with your skyling and what's next with its time.
    - Tap the wheel → it **flips to the timeline**; tap again → back.
    - On the large one, the **arrows** move your skyling to the next or previous thing.
    - Tick a to-do on the large one → it ticks; open the app → it's ticked there too.
    - Tap a row → Skylings opens on that thing. Tap **Talk** → a voice chat opens.
    - Close Skylings fully, then tap the widget → it opens at the right place.
12b. **Lock Screen**: long-press the Lock Screen › Customize › Lock Screen › tap the widget area › Skylings: add the **round** one and the **wide** one, and the one-line one above the clock. To-dos say only "To-do" there; class and job names show.
12c. **Live strip**: during a class or shift (or 15 minutes before one), open the app → the strip appears on the Lock Screen and, on an iPhone 14 Pro or newer, in the Dynamic Island with your skyling. If nothing appears: iPhone Settings › Skylings › Live Activities is on.
13. **Face ID** on the sign-in screen → the passkey sheet. If nothing appears: iPhone Settings › Passwords › search "lifeflow"; no passkey there means none was ever made.

**Only a real phone can prove** these (the cloud tests can't): the screen edges around the Dynamic Island and home bar, upright and sideways; the iPhone's own notification dialog and its token reaching us (check 11); passkeys and Sign in with Apple inside the app; Google through the system sheet; no zoom when typing; no rubber-band stretch.

Send the App Store chat one message: the numbers that failed, with a screenshot each.
