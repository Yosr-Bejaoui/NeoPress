import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check } from 'lucide-react';
import Header from '../components/MainHeader';
import Footer from '../components/Footer';
import { contactService } from '../services/api';

const CONTENT = {
  about: {
    eyebrow: 'About NeoPress',
    title: 'Independent reporting across three languages, side by side.',
    intro:
      'NeoPress brings Tunisia and world dispatches together in Arabic, French, and English—so readers can follow the same developing story across local and international newsrooms without losing context.',
    sections: [
      {
        heading: 'How We Curate',
        body: 'Incoming reports from trusted Tunisian and international outlets are clustered when they cover the same event. That lets you read a concise briefing and compare how different newsrooms frame the story in one calm reading room.',
      },
      {
        heading: 'Trilingual Reading',
        body: 'Switch the front page or any individual story between Arabic, French, and English at any time. Original source labels remain visible so you always know which outlet published the report and in what language.',
      },
      {
        heading: 'Editorial Attribution',
        body: 'NeoPress does not claim authorship of third-party reporting. Every dispatch displays the publishing outlet name and links directly to the original article so you can support the journalists behind the story.',
      },
    ],
  },
  privacy: {
    eyebrow: 'Privacy Policy',
    title: 'Simple, local-first privacy.',
    intro:
      'We keep NeoPress calm and respectful of your reading habits. We do not sell reader data or embed behavioral advertising trackers.',
    sections: [
      {
        heading: 'Saved Articles & Preferences',
        body: 'Your bookmarked stories, preferred language, region selection, light/dark theme, and reading font size are stored locally in your browser via localStorage. Clearing your browser data removes them immediately.',
      },
      {
        heading: 'External Links',
        body: 'When you follow a source link to read a full article on a publisher’s website, that site’s own privacy policy and cookie practices apply. NeoPress opens external outlets in a new tab with referrer protections enabled.',
      },
      {
        heading: 'Updates to This Policy',
        body: 'If our platform adds optional reader accounts or cloud syncing in the future, this page will be updated before any new data is collected.',
      },
    ],
  },
  terms: {
    eyebrow: 'Terms of Service',
    title: 'Clear terms for readers and publishers.',
    intro:
      'By using NeoPress, you agree to respect both the platform and the independent newsrooms whose headlines and links appear here.',
    sections: [
      {
        heading: 'Third-Party Content',
        body: 'Headlines, excerpts, and external links belong to their respective publishers. NeoPress provides clustering, reading formatting, and on-demand translation strictly as a discovery and accessibility aid.',
      },
      {
        heading: 'Translation Notice',
        body: 'Automated translations between Arabic, French, and English are offered for convenience and may contain minor phrasing nuances. For exact quotations or official statements, please verify with the linked original source.',
      },
      {
        heading: 'Acceptable Use',
        body: 'Please do not misuse, scrape, or disrupt the service. We may update these terms as NeoPress evolves.',
      },
    ],
  },
};

const InfoPage = ({ page = 'about' }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleContactSubmit = async (e) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedMessage = message.trim();
    if (!trimmedName || !trimmedEmail || !trimmedMessage || submitting) return;

    setSubmitError('');
    setSubmitting(true);
    try {
      await contactService.submit({
        name: trimmedName,
        email: trimmedEmail,
        message: trimmedMessage,
        website
      });
      setSubmitted(true);
    } catch (err) {
      setSubmitError(err?.message || 'Could not send your message. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (page === 'contact') {
    return (
      <div className="min-h-screen bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9] flex flex-col">
        <Header />

        <main className="flex-1 max-w-[65ch] w-full mx-auto px-5 sm:px-6 py-12 sm:py-16">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-muted dark:text-[#9E988E] hover:text-lapis dark:hover:text-lapis-dark transition-colors mb-8"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
            <span>Back to Front Page</span>
          </Link>

          <p className="text-[12.5px] font-semibold text-lapis dark:text-lapis-dark mb-2.5">
            Contact
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.02em] leading-[1.14] text-ink dark:text-[#F2EFE9] mb-4">
            Get in touch with NeoPress.
          </h1>
          <p className="text-base leading-relaxed text-ink-soft dark:text-[#C8C2B8] mb-10">
            Have a feedback note, source suggestion, or correction request? Reach the editorial desk
            below or email{' '}
            <a
              href="mailto:contact@neopress.app"
              className="text-lapis dark:text-lapis-dark font-medium hover:underline"
            >
              contact@neopress.app
            </a>
            .
          </p>

          {submitted ? (
            <div className="py-8 border-y border-paper-line dark:border-ink-rule">
              <div className="flex items-center gap-2 text-lapis dark:text-lapis-dark font-semibold mb-2">
                <Check className="w-5 h-5" strokeWidth={2} />
                <span>Message sent</span>
              </div>
              <p className="text-sm text-ink-soft dark:text-[#C8C2B8] leading-relaxed mb-5">
                Thank you, {name}. Your note has been received by the NeoPress editorial desk—we
                typically review corrections and source requests within 2 business days.
              </p>
              <div className="flex flex-wrap items-center gap-5 text-sm">
                <Link
                  to="/"
                  className="font-semibold text-ink dark:text-[#F2EFE9] hover:text-lapis dark:hover:text-lapis-dark transition-colors"
                >
                  Back to Front Page
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setSubmitError('');
                    setName('');
                    setEmail('');
                    setMessage('');
                    setWebsite('');
                  }}
                  className="font-medium text-lapis dark:text-lapis-dark hover:underline"
                >
                  Write another message
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleContactSubmit}
              className="space-y-6 pt-8 border-t border-paper-line dark:border-ink-rule"
            >
              <div>
                <label
                  htmlFor="contact-name"
                  className="block text-[13px] font-medium text-ink-soft dark:text-[#C8C2B8] mb-2"
                >
                  Name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule rounded-sm text-sm text-ink dark:text-[#F2EFE9] focus:outline-none focus:border-lapis dark:focus:border-lapis-dark"
                  placeholder="Your name"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-email"
                  className="block text-[13px] font-medium text-ink-soft dark:text-[#C8C2B8] mb-2"
                >
                  Email
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule rounded-sm text-sm text-ink dark:text-[#F2EFE9] focus:outline-none focus:border-lapis dark:focus:border-lapis-dark"
                  placeholder="you@example.com"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-message"
                  className="block text-[13px] font-medium text-ink-soft dark:text-[#C8C2B8] mb-2"
                >
                  Message
                </label>
                <textarea
                  id="contact-message"
                  required
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule rounded-sm text-sm text-ink dark:text-[#F2EFE9] focus:outline-none focus:border-lapis dark:focus:border-lapis-dark resize-y"
                  placeholder="Share feedback, a source to include, or a correction..."
                />
              </div>

              {/* Hidden honeypot field for spam bots */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="contact-website">Website</label>
                <input
                  id="contact-website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>

              {submitError && (
                <p
                  role="alert"
                  className="text-sm text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 px-3.5 py-2.5 rounded-sm"
                >
                  {submitError}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="bg-ink dark:bg-[#F2EFE9] text-paper dark:text-ink-obsidian px-6 py-2.5 rounded-sm text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submitting ? 'Sending…' : 'Send Message'}
              </button>
            </form>
          )}
        </main>

        <Footer />
      </div>
    );
  }

  const data = CONTENT[page] || CONTENT.about;

  return (
    <div className="min-h-screen bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9] flex flex-col">
      <Header />

      <main className="flex-1 max-w-[65ch] w-full mx-auto px-5 sm:px-6 py-12 sm:py-16">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-muted dark:text-[#9E988E] hover:text-lapis dark:hover:text-lapis-dark transition-colors mb-8"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
          <span>Back to Front Page</span>
        </Link>

        <p className="text-[12.5px] font-semibold text-lapis dark:text-lapis-dark mb-2.5">
          {data.eyebrow}
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.02em] leading-[1.14] text-ink dark:text-[#F2EFE9] mb-5">
          {data.title}
        </h1>
        <p className="text-[1.0625rem] leading-[1.7] text-ink-soft dark:text-[#C8C2B8] pb-8 mb-8 border-b border-paper-line dark:border-ink-rule">
          {data.intro}
        </p>

        <div className="space-y-9">
          {data.sections.map((sec) => (
            <section key={sec.heading}>
              <h2 className="font-display text-xl font-semibold text-ink dark:text-[#F2EFE9] mb-2.5">
                {sec.heading}
              </h2>
              <p className="text-[15.5px] leading-[1.75] text-ink-soft dark:text-[#C8C2B8]">
                {sec.body}
              </p>
            </section>
          ))}
        </div>

        <p className="mt-12 pt-6 border-t border-paper-line dark:border-ink-rule text-xs text-ink-muted dark:text-[#9E988E]">
          Last updated December 2026 · Edited by Yosr Bejaoui
        </p>
      </main>

      <Footer />
    </div>
  );
};

export default InfoPage;
