import { GuideLayout, Section } from "../GuideLayout";
import AnalyticsChoice from "./AnalyticsChoice";

// Keep this page in step with what the site actually does: analytics in app/page.jsx
// (initAnalytics, track) and email in app/api/save-plan/route.js.
const UPDATED = "29 December 2026";
const DESCRIPTION = "What Wished, the free Walt Disney World planner for UK families, collects, why, who else handles it, and how to have your information removed.";

export const metadata = {
  title: "Privacy",
  description: DESCRIPTION,
  alternates: { canonical: "/privacy" },
  openGraph: {
    type: "website",
    siteName: "Wished",
    locale: "en_GB",
    images: [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: "Wished" }],
    url: "/privacy",
    title: "Privacy | Wished",
    description: DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    images: ["/opengraph-image.png"],
    title: "Privacy | Wished",
    description: DESCRIPTION,
  },
};

const List = ({ children }) => <ul className="list-disc pl-5 space-y-2">{children}</ul>;
const Email = () => <a href="mailto:hello@getwished.com" className="underline underline-offset-2">hello@getwished.com</a>;

export default function PrivacyPage() {
  return (
    <GuideLayout
      active="/privacy"
      eyebrow="Privacy"
      title="Your privacy"
      intro={`Wished is a free planner I run myself. This page explains what it collects, why, who else handles it, and how to have your information removed. Last updated ${UPDATED}.`}
    >
      <Section heading="Who's responsible">
        <p>
          Wished is run by Ross Grey, in the UK. I&rsquo;m responsible for the personal information
          Wished collects (under UK data protection law, I&rsquo;m the &ldquo;controller&rdquo;). For
          anything on this page, email <Email />.
        </p>
      </Section>

      <Section heading="Planning your trip">
        <p>
          The planner works in your browser. While you answer the questions, your answers aren&rsquo;t
          sent to me or stored anywhere by Wished.
        </p>
        <p>
          Your plan link holds your answers inside the link itself: your dates, how many adults and
          children are coming, your hotel type and so on. Anyone you send the link to can open the
          same plan, so share it as you would any trip details.
        </p>
      </Section>

      <Section heading="If you ask for your plan by email">
        <p>
          Wished sends your plan link to the address you give. To do that, your email address, plan
          link and trip details go to Resend, the service that sends Wished&rsquo;s emails.
        </p>
        <List>
          <li>
            <strong className="font-normal text-stone-900">If you leave the reminders box unticked</strong>,
            that&rsquo;s the only email you&rsquo;ll get, and your address isn&rsquo;t put on a list. I
            get a note of the trip details (dates, numbers of adults and children, pace, hotel type)
            without your email address, so I can see how Wished is being used.
          </li>
          <li>
            <strong className="font-normal text-stone-900">If you tick the reminders box</strong>, your
            email address, trip dates and plan link are kept on Wished&rsquo;s reminders list, so I can
            email you before your trip about things like when to book dining and Lightning Lane. My
            note of your sign-up includes your email address. Every reminder has a link to
            unsubscribe, or you can reply and ask.
          </li>
        </List>
      </Section>

      <Section heading="Analytics">
        <p>
          To make Wished better, it counts how the planner is used: which questions people reach,
          which options they choose, and roughly where visits come from, such as a link on Facebook.
          It doesn&rsquo;t record your name or email address, doesn&rsquo;t record your screen, and
          doesn&rsquo;t use cookies. It keeps a random ID in your browser&rsquo;s storage so visits can
          be counted, and it removes your answers from plan links before anything is sent.
        </p>
        <p>
          This is run by PostHog, an analytics service. Under UK rules, analytics used only for
          statistics like this doesn&rsquo;t need you to opt in, but you can turn it off at any time.
          Wished also leaves analytics off if your browser sends &ldquo;Do Not Track&rdquo; or Global
          Privacy Control.
        </p>
        <AnalyticsChoice />
      </Section>

      <Section heading="If you email me">
        <p>
          Emails to <Email /> are forwarded to my own inbox so I can reply. Forwarding is done by
          ImprovMX, an email forwarding service.
        </p>
      </Section>

      <Section heading="Why I use your information">
        <List>
          <li>
            <strong className="font-normal text-stone-900">Sending the plan you asked for:</strong> I
            need your address to give you the service you asked for.
          </li>
          <li>
            <strong className="font-normal text-stone-900">Reminders:</strong> your consent, which you
            give by ticking the box. You can withdraw it at any time.
          </li>
          <li>
            <strong className="font-normal text-stone-900">Sign-up notes, analytics and keeping the site secure:</strong>{" "}
            my legitimate interest in running and improving Wished. I keep this to what&rsquo;s needed,
            and analytics never identifies you.
          </li>
        </List>
      </Section>

      <Section heading="Who else handles it">
        <p>
          I don&rsquo;t sell your information or share it with advertisers. These services handle it
          for me, only to do the jobs above:
        </p>
        <List>
          <li><strong className="font-normal text-stone-900">Resend</strong> sends Wished&rsquo;s emails and holds the reminders list.</li>
          <li><strong className="font-normal text-stone-900">PostHog</strong> runs the analytics.</li>
          <li><strong className="font-normal text-stone-900">Vercel</strong> hosts the website. Like any web host, it handles your IP address and basic browser details to deliver pages and keep the site secure.</li>
          <li><strong className="font-normal text-stone-900">ImprovMX</strong> forwards emails sent to hello@getwished.com.</li>
          <li><strong className="font-normal text-stone-900">Google</strong> provides the inbox where your emails and sign-up notes arrive.</li>
        </List>
        <p>
          Some of these companies are based in the US. Where your information leaves the UK, it&rsquo;s
          protected by the safeguards UK law requires, such as the UK-US data bridge or approved
          contract terms.
        </p>
      </Section>

      <Section heading="How long I keep it">
        <List>
          <li><strong className="font-normal text-stone-900">Plan emails without reminders:</strong> Resend keeps a delivery record for a short time. Nothing goes on a list.</li>
          <li><strong className="font-normal text-stone-900">Reminders list:</strong> until you unsubscribe, and no longer than six months after your trip ends.</li>
          <li><strong className="font-normal text-stone-900">Sign-up notes and emails you send me:</strong> as long as I need them, and no longer than 12 months.</li>
          <li><strong className="font-normal text-stone-900">Analytics:</strong> up to a year, then PostHog deletes it.</li>
        </List>
      </Section>

      <Section heading="Your rights">
        <p>
          You can ask me for a copy of what I hold about you, ask me to correct it or delete it, or ask
          me to stop using it. Email <Email /> and I&rsquo;ll reply within a month.
        </p>
        <p>
          If you&rsquo;re unhappy with how I&rsquo;ve handled your information, you can complain to the
          Information Commissioner&rsquo;s Office (ICO) at{" "}
          <a href="https://ico.org.uk/make-a-complaint/" className="underline underline-offset-2">ico.org.uk</a> or
          on 0303 123 1113. I&rsquo;d be grateful for the chance to put it right first.
        </p>
      </Section>

      <Section heading="Children">
        <p>
          Wished is for adults planning a family trip. It asks how many children are coming and their
          rough age group, never their names or birthdays.
        </p>
      </Section>

      <Section heading="Changes">
        <p>
          If Wished starts collecting anything new, I&rsquo;ll update this page and the date at the top
          before it does.
        </p>
      </Section>
    </GuideLayout>
  );
}
