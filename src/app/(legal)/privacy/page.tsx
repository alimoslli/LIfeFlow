import type { Metadata } from "next";
import { siteUrl } from "@/lib/site-host";
import Link from "next/link";
import { LEGAL_EFFECTIVE_DATE, legalDetails, PRIVACY_UPDATED_DATE } from "@/lib/legal";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  alternates: { canonical: "/privacy" },
  title: "Privacy Policy",
  description: "How LifeFlow collects, uses, protects and deletes your information.",
};

export default function PrivacyPolicy() {
  const l = legalDetails();
  const contact = l.email ? (
    <a href={`mailto:${l.email}`}>{l.email}</a>
  ) : (
    <>the contact address listed on this page once published, or by deleting your data directly in the app</>
  );
  return (
    <>
      <h1>Privacy Policy</h1>
      <p>
        Effective {LEGAL_EFFECTIVE_DATE}. Last updated {PRIVACY_UPDATED_DATE}.
      </p>

      <p>
        LifeFlow is a personal organizer for your money, school, work, schedule, health and notes, with a built-in AI character, your skyling. LifeFlow is run
        by {l.operator}. Where this policy says &quot;we&quot; or &quot;us&quot;, it means LifeFlow. This policy explains what information we collect, why, who
        we share it with, how long we keep it, and the choices you have. We wrote it to match how the app actually works.
      </p>

      <h2>The short version</h2>
      <ul>
        <li>We collect what you put into LifeFlow and what you choose to connect. We use it only to run LifeFlow for you.</li>
        <li>
          We do not sell your personal information, we do not use it for advertising, and we do not use it to train shared AI models. What your skyling learns
          about your routines comes only from your own data, stays in your account and is deleted with it.
        </li>
        <li>Your data is separated from every other account at the database level, and connection tokens are encrypted.</li>
        <li>You can export everything or delete your account and its data at any time from Settings.</li>
      </ul>

      <h2>1. Information we collect</h2>
      <h3>Information you give us</h3>
      <ul>
        <li>
          <strong>Account details:</strong> your name, email address, time zone, and a password, which we store only as a salted, one-way hash. If you turn on
          two-step sign-in, we store an encrypted authenticator secret and hashed backup codes. When you set up LifeFlow we ask for your birthday, to confirm
          you are 13 or older and to tailor your plans, and, if you give them, your school and where you work, to tailor your plans. Your birthday and school
          are never sent to the AI model; where you work is saved as a job and used like any job you add. You can change or remove your birthday in Settings.
        </li>
        <li>
          <strong>Your content:</strong> anything you add, such as accounts and balances, transactions, budgets, goals, bills, classes, assignments, work shifts
          and pay, calendar events, tasks, notes, files you attach, and settings such as your skyling&apos;s name, personality and voice.
        </li>
        <li>
          <strong>Conversations with your skyling:</strong> the messages you type or speak, the skyling&apos;s replies, and the actions it took for you. Voice
          is processed live and we keep a text transcript, not the audio recording.
        </li>
        <li>
          <strong>Memories:</strong> facts and preferences you ask the skyling to remember or approve from its suggestions. You can see, edit and delete each
          one in Settings.
        </li>
      </ul>

      <h3>Text messages</h3>
      <p>
        If you choose to text your skyling, we store your mobile number and the messages you exchange, like any other conversation. We use your number only to
        send you a sign-up code and the skyling&apos;s replies to your texts. We never sell your number or use it for marketing.{" "}
        <strong>
          No mobile information will be shared with third parties or affiliates for marketing or promotional purposes. Text messaging opt-in data and consent
          are not shared with any third parties.
        </strong>{" "}
        Reply STOP to opt out at any time, or remove your number in Settings.
      </p>

      <h3>Information from services you connect</h3>
      <p>Connections are optional and you can disconnect them at any time.</p>
      <ul>
        <li>
          <strong>Google (Gmail and Google Calendar):</strong> if you connect your Google account, we access the email messages, drafts and calendar events
          needed to answer your requests, for example to find an email, summarize your inbox, draft a reply you review, or show and add calendar events. Once
          Google is connected and you have allowed the skyling, it also reads your new email automatically each morning (the first time, up to 50 emails from
          the last 30 days) for due dates, exam changes, bills, receipts, deliveries and bookings, and puts what it finds on your sky, with Undo. The same goes
          for any other email account you connect later. You can turn this off anytime in Settings, under Integrations, without disconnecting. We store your
          Google access tokens encrypted. From each email it reads we keep what was found, meaning details such as amounts, dates, confirmation numbers and the
          last digits of a card or account, and the email&apos;s sender, subject and message ID (so the same email is never filed twice), not the email itself
          or a copy of your mailbox. Calendar events you sync are stored so they appear in your plan.
        </li>
        <li>
          <strong>Apple Health:</strong> your skyling reads Apple Health data only if you connect it, for example with the shortcut on your iPhone, and only the
          health measurements you choose (for example steps, sleep, active energy, heart rate and weight). It is stored on our servers, not in iCloud, and it is
          deleted with your account. It is used to show you your own health information and to help you, and it is never used for advertising or marketing and
          never sold. You can disconnect at any time.
        </li>
      </ul>

      <h3>Information collected automatically</h3>
      <ul>
        <li>
          <strong>Security and service records:</strong> sign-in times, the device&apos;s browser type, IP address used for rate limiting, and a log of
          sensitive account actions you can view in Settings.
        </li>
        <li>
          <strong>Skyling usage measurements:</strong> for each request, how long it took, how many steps and tools it used, whether it succeeded, and how much
          AI processing it used. These records do not contain what you said.
        </li>
        <li>
          <strong>Cookies:</strong> we use only essential cookies, to keep you signed in, to complete two-step sign-in, and to remember your light or dark
          theme. We do not use advertising or cross-site tracking cookies, and we do not use third-party analytics.
        </li>
      </ul>

      <h2>2. How we use information</h2>
      <ul>
        <li>To provide LifeFlow: showing your day, plans and finances, and letting your skyling read and update your records when you ask.</li>
        <li>To personalize your skyling with the memories and settings you approve.</li>
        <li>To keep your account secure, prevent abuse, and fix problems.</li>
        <li>To measure and improve the speed, reliability and cost of the skyling, using the usage measurements described above.</li>
        <li>To communicate with you about your account or important changes to LifeFlow.</li>
      </ul>
      <p>
        We do not sell or rent personal information, use it for targeted advertising, or use your content, health data or Google data to train artificial
        intelligence models. We never use Apple Health data for advertising or marketing, and we never sell it or give it to advertisers, data brokers or
        information resellers. We only use your information in other ways with your consent.
      </p>

      <h2 id="ai">3. Your skyling (the AI)</h2>
      <p>
        Nothing is sent to our AI provider until you allow it. The first time you use the skyling, we ask; you can turn it off anytime in Settings, under your
        skyling, and the rest of LifeFlow keeps working.
      </p>
      <p>
        When you use the skyling, the parts of your information needed to answer your request (your message, relevant records, relevant approved memories, and,
        if you ask about them, your email, calendar or health data; and each new email it reads for you automatically) are sent to our AI provider, OpenAI, to
        generate the response. OpenAI processes this under its API terms. Under those terms, OpenAI does not use data sent through its API to train its models
        by default, and it may retain data for a limited period to detect abuse. We send requests with OpenAI&apos;s response storage turned off, and your
        conversation history is stored in your LifeFlow account, not with OpenAI.
      </p>
      <p>
        When your skyling needs your health numbers to help you, it looks them up and sends them to the AI service that powers it, only to write that answer.
        They are never used for advertising, never sold, and never used to train any model. For example, it may look at your steps or sleep when you say you are
        tired or ask about your sleep. That AI service is OpenAI. What is sent is a summary of your recent measurements: the latest value, the average and the
        daily totals for the days in question (steps, sleep, active energy, exercise, resting heart rate, weight, distance and mindful minutes, and anything you
        logged by hand). Apple Health is read only if you connect it, it is not stored in iCloud, and you can disconnect it at any time.
      </p>
      <p>
        The skyling only changes your data through defined actions, shows you what it changed, and asks for your confirmation before deleting things or sending
        anything outside LifeFlow, such as an email.
      </p>

      <h2>4. Google user data</h2>
      <p>
        LifeFlow&apos;s use and transfer to any other app of information received from Google APIs will adhere to the{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">
          Google API Services User Data Policy
        </a>
        , including the Limited Use requirements. Specifically, we use Google data only to provide the features you use in LifeFlow; we do not transfer it to
        others except as needed to provide those features (including to our AI provider to answer your request), to comply with law, or as part of a merger or
        acquisition with notice to you; we do not use it for advertising; and no person reads it unless you give us permission for a specific message, it is
        needed for security or legal reasons, or it is aggregated and anonymized for internal operations.
      </p>

      <h3>Canvas and school records</h3>
      <p>
        If you connect Canvas, LifeFlow reads your active classes and assignments (names, due dates, points and links) with an access token you create. The
        token is stored encrypted and you can disconnect at any time. LifeFlow never submits work, posts or changes anything in Canvas, and uses this data only
        to show it to you and help you plan. It is not shared with your school or anyone else. Your skyling never does graded work for you; see{" "}
        <Link href="/integrity">Academic integrity</Link>.
      </p>

      <h2>5. Who we share information with</h2>
      <p>
        We share information only with service providers that help us run LifeFlow, under contracts that limit their use of it, and only as needed. Each of them
        must protect your information at least as well as this policy does:
      </p>
      <table>
        <thead>
          <tr>
            <th>Provider</th>
            <th>Purpose</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Vercel</td>
            <td>Hosting the app</td>
          </tr>
          <tr>
            <td>Neon</td>
            <td>Database hosting</td>
          </tr>
          <tr>
            <td>OpenAI</td>
            <td>Generating the skyling&apos;s responses, including live voice</td>
          </tr>
          <tr>
            <td>Google</td>
            <td>Sign in with Google, and Gmail and Google Calendar, only if you use or connect them</td>
          </tr>
          <tr>
            <td>Apple</td>
            <td>Sign in with Apple, only if you use it</td>
          </tr>
          <tr>
            <td>Plaid</td>
            <td>Connecting your bank accounts, only if you connect one</td>
          </tr>
          <tr>
            <td>Twilio</td>
            <td>Sending and receiving text messages, only if you add your number</td>
          </tr>
          <tr>
            <td>Resend</td>
            <td>Sending account emails, such as password resets</td>
          </tr>
        </tbody>
      </table>
      <p>
        We may also disclose information if required by law or to protect the rights, safety and security of our users or the public, and in connection with a
        merger, acquisition or sale of assets, in which case this policy will continue to apply or you will be notified.
      </p>

      <h2>6. How we protect information</h2>
      <ul>
        <li>All traffic is encrypted in transit with HTTPS.</li>
        <li>Each account&apos;s records are isolated in the database, so one account cannot read another&apos;s data.</li>
        <li>Passwords are hashed, sign-in attempts are rate limited, and you can turn on two-step sign-in.</li>
        <li>Tokens for connected services and authenticator secrets are encrypted at rest.</li>
      </ul>
      <p>
        No method of storage or transmission is completely secure, but we work to protect your information and will notify you of a breach affecting it as
        required by law.
      </p>

      <h2>7. How long we keep information</h2>
      <p>
        We keep your information for as long as your account exists. When you delete your account, your data is deleted from our database right away; copies in
        our providers&apos; backups expire within their normal backup periods. Rate-limit records are deleted after about a day, and expired sign-in sessions
        are cleared automatically. Disconnecting Google removes your stored Google tokens.
      </p>
      <p>
        When you delete your account we remove your data, except a one-way fingerprint of your email address, kept so the same address can&apos;t earn a second
        invite credit. It can&apos;t be turned back into your address.
      </p>

      <h2>8. Your choices and rights</h2>
      <ul>
        <li>
          <strong>Access and portability:</strong> download all your data from <Link href="/settings/data">Settings, Privacy &amp; data</Link>.
        </li>
        <li>
          <strong>Correction:</strong> edit your profile, records and memories in the app.
        </li>
        <li>
          <strong>Deletion:</strong> delete individual records, memories or conversations, or delete your whole account from Settings.
        </li>
        <li>
          <strong>Connections:</strong> disconnect Google or revoke the Apple Health shortcut at any time. You can also remove LifeFlow&apos;s access from your
          Google account settings.
        </li>
        <li>
          <strong>Skyling memory:</strong> turn memory suggestions off, and review or delete what the skyling remembers.
        </li>
      </ul>
      <p>
        Depending on where you live, you may have additional rights, such as the right to know what personal information we collect, to correct or delete it,
        and to not be discriminated against for exercising these rights. California residents: we do not sell or share personal information for cross-context
        behavioral advertising, and we use sensitive personal information (such as account credentials and health data) only to provide the service you request.
        To make a request we cannot handle through the app, contact us at {contact}. We will verify your request using your account.
      </p>

      <h2>9. Children</h2>
      <p>
        LifeFlow is not intended for children under 13, and we do not knowingly collect personal information from them. We ask for a birthday when an account is
        set up, and once from accounts made before we asked. If it shows someone is under 13, at setup or later, the account is locked: it can&apos;t be used,
        any bank or Google connection is closed, and we keep only the email address, the sign-in it was created with, its security log (when and from where it
        signed in) and a note that it is locked, not the birthday, the name, the time zone or anything else they entered or connected. An account that has been
        in use is locked only after the person confirms the date they entered. If a locked account had a paid plan, we review it and end it ourselves. A locked
        account can be deleted from the lock screen, which removes the email and sign-in too. If you believe a child under 13 has created an account, contact us
        and we will delete it.
      </p>

      <h2>10. International users</h2>
      <p>LifeFlow is operated from the United States and your information is processed and stored in the United States.</p>

      <h2>11. Changes to this policy</h2>
      <p>
        If we change this policy, we will update the effective date above. If a change materially affects how we use your information, we will tell you in the
        app before it takes effect.
      </p>

      <h2>12. Contact</h2>
      <p>Questions or requests about privacy: {contact}.</p>
    </>
  );
}
