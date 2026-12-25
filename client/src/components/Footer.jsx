import React from 'react';
import { Link } from 'react-router-dom';
import { NeoPressWordmark } from './NeoPressMark';

const Footer = () => {
  return (
    <footer className="bg-paper-tint dark:bg-ink-band border-t border-paper-line dark:border-ink-rule mt-16 pb-20 sm:pb-0 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="py-12 grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-6">
            <Link
              to="/"
              className="inline-flex items-center mb-3.5 hover:opacity-85 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-lapis dark:focus-visible:ring-lapis-dark rounded-sm"
              aria-label="NeoPress home"
            >
              <NeoPressWordmark size="footer" />
            </Link>
            <p className="text-ink-soft dark:text-[#A8A29A] text-sm leading-relaxed max-w-md">
              An independent trilingual news reader bringing Tunisia and world reporting together
              across Arabic, French, and English—with side-by-side source attribution.
            </p>
          </div>

          <div className="md:col-span-3">
            <h4 className="text-xs font-semibold tracking-wide text-ink-muted dark:text-[#9E988E] mb-4">
              Sections
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link
                  to="/?region=tunisia"
                  className="text-ink-soft dark:text-[#C8C2B8] hover:text-lapis dark:hover:text-lapis-dark transition-colors"
                >
                  Tunisia Edition
                </Link>
              </li>
              <li>
                <Link
                  to="/?region=world"
                  className="text-ink-soft dark:text-[#C8C2B8] hover:text-lapis dark:hover:text-lapis-dark transition-colors"
                >
                  World Coverage
                </Link>
              </li>
              <li>
                <Link
                  to="/about"
                  className="text-ink-soft dark:text-[#C8C2B8] hover:text-lapis dark:hover:text-lapis-dark transition-colors"
                >
                  About
                </Link>
              </li>
              <li>
                <Link
                  to="/contact"
                  className="text-ink-soft dark:text-[#C8C2B8] hover:text-lapis dark:hover:text-lapis-dark transition-colors"
                >
                  Contact
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <h4 className="text-xs font-semibold tracking-wide text-ink-muted dark:text-[#9E988E] mb-4">
              Information
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link
                  to="/privacy"
                  className="text-ink-soft dark:text-[#C8C2B8] hover:text-lapis dark:hover:text-lapis-dark transition-colors"
                >
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link
                  to="/terms"
                  className="text-ink-soft dark:text-[#C8C2B8] hover:text-lapis dark:hover:text-lapis-dark transition-colors"
                >
                  Terms of Service
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="py-6 border-t border-paper-line dark:border-ink-rule flex flex-col sm:flex-row justify-between items-center gap-3 text-xs text-ink-muted dark:text-[#9E988E]">
          <p className="tabular-nums">© {new Date().getFullYear()} NeoPress. All rights reserved.</p>
          <p>Edited by Yosr Bejaoui</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;