'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { createPendulum } from '../lib/pendulum/engine';
import { trackMBMBEvent } from './MarketingAndAnalyticsScripts';
import '../lib/pendulum/pendulum.css';

const textOf = (q) => (typeof q === 'string' ? q : q?.text || '');

export default function PendulumHero({
  font,
  tracking,
  className,
  children,
  ...options
}) {
  const rootRef = useRef(null);
  const handleRef = useRef(null);
  const didMountRef = useRef(false);
  const [initial] = useState(options);
  const latestRef = useRef(options);
  latestRef.current = options;
  const router = useRouter();

  useEffect(() => {
    const host = rootRef.current;
    if (!host) return undefined;
    const instance = createPendulum(host, latestRef.current);
    handleRef.current = instance;
    return () => {
      instance.destroy();
      handleRef.current = null;
    };
  }, []);

  const serialized = JSON.stringify(options);
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    if (!serialized) return;
    handleRef.current?.update(latestRef.current);
  }, [serialized]);

  const handleHitClick = (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    const href = e.currentTarget.getAttribute('href') || '';
    if (!href || href === '#') {
      e.preventDefault();
      return;
    }
    const label = e.currentTarget.getAttribute('aria-label') || 'Pendulum CTA';
    trackMBMBEvent('cta_click', {
      event_category: 'pendulum_hero',
      destination: href,
      cta_text: label,
      page_path: window.location.pathname,
    });
    const hashIdx = href.indexOf('#');
    if (hashIdx !== -1) {
      const pathPart = href.slice(0, hashIdx) || window.location.pathname;
      const targetId = href.slice(hashIdx + 1);
      if (pathPart === window.location.pathname && targetId) {
        const targetEl = document.getElementById(targetId);
        if (targetEl) {
          e.preventDefault();
          targetEl.scrollIntoView({ behavior: 'smooth' });
          return;
        }
      }
    }
    if (href.startsWith('/') && !href.startsWith('//')) {
      e.preventDefault();
      router.push(href);
    }
  };

  const initialQuestions = Array.isArray(initial.questions) ? initial.questions : [];
  const initialAnswer = initial.answer || 'We recover it.';
  const upperClass = initial.uppercase !== false ? ' pd-upper' : '';
  const wipeClass = initial.wipe ? ' pd-wipe-on' : '';
  const extraClass = className ? ` ${className}` : '';

  return (
    <section
      ref={rootRef}
      aria-label="Interactive Revenue Recovery Pendulum"
      className={`pd${upperClass}${wipeClass}${extraClass}`}
      style={{
        ...(font ? { '--pd-font': font } : {}),
        ...(tracking ? { '--pd-track': tracking } : {}),
      }}
    >
      <div className="pd-wipe" aria-hidden="true" />
      <div className="pd-glow" aria-hidden="true" />
      <div className="pd-top-scrim" aria-hidden="true" />

      <p className="pd-sr" data-sr>
        {`${initialQuestions.map(textOf).join(' ')} ${initialAnswer}`}
      </p>

      <div className="pd-lines" aria-hidden="true">
        <p className="pd-line pd-q">
          <span data-q>{textOf(initialQuestions[0] ?? 'Denied claims piling?')}</span>
        </p>
        <p className="pd-line pd-a">
          <span data-a>{initialAnswer}</span>
        </p>
      </div>

      <a
        className="pd-hit"
        href={initial.answerLink || '/consultation'}
        aria-label={initialAnswer}
        onClick={handleHitClick}
      >
        <span className="pd-sr" data-hit-sr>
          {initialAnswer}
        </span>
      </a>
      <div className="pd-shadow" aria-hidden="true" />
      <svg className="pd-cord" aria-hidden="true">
        <title>Pendulum cord</title>
        <line />
        <circle r="3.4" />
      </svg>
      <canvas className="pd-gl" />
      <span
        className="pd-grab"
        role="slider"
        aria-label="Drag pendulum left or right"
        aria-valuemin={-100}
        aria-valuemax={100}
        aria-valuenow={0}
        aria-valuetext="Interactive pendulum"
        tabIndex={0}
      >
        <span className="pd-arrows" aria-hidden="true">
          <svg className="pd-arrow pd-arrow-l" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <title>Drag left</title>
            <path
              d="M15 6L9 12L15 18"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <svg className="pd-arrow pd-arrow-r" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <title>Drag right</title>
            <path
              d="M9 6L15 12L9 18"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </span>

      {children ? <div className="pd-foot">{children}</div> : null}
    </section>
  );
}
