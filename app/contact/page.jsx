import { GuideLayout, Section } from "../GuideLayout";
import CopyEmail from "./CopyEmail";

const DESCRIPTION = "Get in touch with Wished, the free Walt Disney World planner for UK families. Questions about your plan, something it got wrong, or an idea.";

export const metadata = {
  title: "Contact",
  description: DESCRIPTION,
  alternates: { canonical: "/contact" },
  openGraph: {
    type: "website",
    siteName: "Wished",
    locale: "en_GB",
    images: [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: "Wished" }],
    url: "/contact",
    title: "Contact Wished",
    description: DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    images: ["/opengraph-image.png"],
    title: "Contact Wished",
    description: DESCRIPTION,
  },
};

export default function ContactPage() {
  return (
    <GuideLayout
      active="/contact"
      eyebrow="Contact"
      title="Get in touch"
      intro="A question about your plan, something Wished got wrong, or an idea for what it should do next. Email is the best way to reach me, and I read every message myself."
    >
      <CopyEmail />

      <Section heading="If something in your plan looks wrong">
        <p>
          Tell me which day and what it said. Press &ldquo;Copy link&rdquo; on your plan and paste the
          link into your email, so I can see exactly what you saw.
        </p>
      </Section>

      <Section heading="What I can't help with">
        <p>
          Wished is independent. It isn&rsquo;t part of Disney, so I can&rsquo;t help with bookings,
          tickets, dining reservations or refunds. For those, contact Walt Disney World or whoever you
          booked your holiday with.
        </p>
      </Section>
    </GuideLayout>
  );
}
