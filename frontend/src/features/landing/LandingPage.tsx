import { useEffect, useMemo, useState } from 'react';
import { Button, Icon, Typography } from '@ds/primitives';
import { Card, ContentSwitcher } from '@ds/composite';
import { Container } from '@ds/layout';
import { useLocale } from '@i18n/LocaleProvider';
import { cn } from '@utils/cn';
// Official Financial Academy photographs (repo) — imported as URLs (hashed,
// cacheable files; never inlined).
import expertAboutImage from '@/assets/icons/expert-about.png';
import whyJoinImage from '@/assets/icons/students_gateway_why_us_500kb.webp';
import { getLandingContent, type LandingContent, type LandingStep } from './landing.content';
import styles from './LandingPage.module.css';

/**
 * Expert Hub landing page (`EH-PUB-01`) — the "منصة الخبراء" marketing page in
 * the v2 redesign composition (`PUB-Landing-v2` and its Why / Goals / Fields /
 * Terms states): a rounded brand hero with the invitation card, the About and
 * join-guideline segmented switchers over tick-list panels, the four numbered
 * collaboration steps, and the closing brand CTA.
 *
 * Composed from approved Design System components only — Container, Card,
 * ContentSwitcher, Button, Icon, Typography — and token-only, RTL-first CSS.
 * The brand surface uses the primary ref tokens until FADS has semantic
 * brand-surface tokens (redesign gap G1). The header/footer chrome comes from
 * the Expert Hub public shell. All copy, icons and CTA targets come from
 * `landing.content.ts`.
 */

/** Eyebrow (with its leading bar) + h2 block that opens each section. */
function SectionHeading({
  eyebrow,
  title,
  titleId,
  body,
}: {
  readonly eyebrow: string;
  readonly title: string;
  readonly titleId: string;
  readonly body?: string;
}) {
  return (
    <div className={styles.sectionIntro}>
      <span className={styles.eyebrow}>{eyebrow}</span>
      <Typography as="h2" id={titleId} variant="display-md">
        {title}
      </Typography>
      {body != null && (
        <Typography as="p" variant="text-lg" color="muted" className={styles.sectionBody}>
          {body}
        </Typography>
      )}
    </div>
  );
}

/** A ruled list of ticked statements (About panels and join guidelines). */
function TickList({
  items,
  label,
  columns = 1,
}: {
  readonly items: readonly { readonly id: string; readonly text: string }[];
  readonly label: string;
  readonly columns?: 1 | 2;
}) {
  return (
    <ul className={styles.tickList} data-columns={columns} aria-label={label}>
      {items.map((item) => (
        <li key={item.id} className={styles.tickItem}>
          <span className={styles.tick}>
            <Icon name="task-done-01" size="sm" tone="inherit" decorative />
          </span>
          <Typography as="span" variant="text-md">
            {item.text}
          </Typography>
        </li>
      ))}
    </ul>
  );
}

/** One numbered collaboration step card. */
function StepCard({ step, index }: { readonly step: LandingStep; readonly index: number }) {
  return (
    <li className={styles.step}>
      <div className={styles.stepHead}>
        <span className={styles.stepNumber} aria-hidden="true">
          {index + 1}
        </span>
        <span className={styles.stepIcon}>
          <Icon name={step.icon} size="md" tone="inherit" decorative />
        </span>
      </div>
      <Typography as="h3" variant="text-lg" weight="bold">
        {step.title}
      </Typography>
      <Typography as="p" variant="text-md" color="muted">
        {step.description}
      </Typography>
    </li>
  );
}

/** The About segmented panels (عن المنصة / لماذا تنضم / أهداف المنصة). */
function AboutPanels({
  content,
  active,
}: {
  readonly content: LandingContent['about'];
  readonly active: string;
}) {
  if (active === content.whyTab.id) {
    return (
      <Card effect="stroke" className={styles.panel}>
        <Typography as="h3" variant="display-md" className={styles.panelHeading}>
          {content.whyTab.heading}
        </Typography>
        <TickList items={content.whyTab.items} label={content.whyTab.heading} columns={2} />
        <div>
          <Button
            variant="primary"
            size="lg"
            href={content.whyTab.ctaHref}
            iconStart={<Icon name="add-circle" size="md" decorative />}
          >
            {content.whyTab.ctaLabel}
          </Button>
        </div>
      </Card>
    );
  }

  if (active === content.goalsTab.id) {
    return (
      <Card effect="stroke" className={styles.panel}>
        <Typography as="h3" variant="display-md" className={styles.panelHeading}>
          {content.goalsTab.heading}
        </Typography>
        <TickList items={content.goalsTab.items} label={content.goalsTab.heading} columns={2} />
      </Card>
    );
  }

  return (
    <Card effect="stroke" className={cn(styles.panel, styles.mediaPanel)}>
      <img className={styles.mediaImage} src={expertAboutImage} alt={content.aboutTab.imageAlt} />
      <div className={styles.panelText}>
        <Typography as="h3" variant="display-md" className={styles.panelHeading}>
          {content.aboutTab.heading}
        </Typography>
        {content.aboutTab.paragraphs.map((paragraph, index) => (
          <Typography key={index} as="p" variant="text-md" color="muted">
            {paragraph}
          </Typography>
        ))}
      </div>
    </Card>
  );
}

export default function LandingPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getLandingContent(locale), [locale]);
  const [aboutTab, setAboutTab] = useState(content.about.aboutTab.id);
  const [guidelineTab, setGuidelineTab] = useState(content.eligibility.tabs[0]?.id ?? '');

  useEffect(() => {
    document.title = content.documentTitle;
  }, [content.documentTitle]);

  const aboutOptions = [
    { value: content.about.aboutTab.id, label: content.about.aboutTab.label },
    { value: content.about.whyTab.id, label: content.about.whyTab.label },
    { value: content.about.goalsTab.id, label: content.about.goalsTab.label },
  ];

  const guidelineOptions = content.eligibility.tabs.map((tab) => ({
    value: tab.id,
    label: tab.label,
  }));
  const activeGuideline =
    content.eligibility.tabs.find((tab) => tab.id === guidelineTab) ?? content.eligibility.tabs[0];

  return (
    <div className={styles.page}>
      <Container className={styles.stack}>
        {/* ── HERO ── rounded brand panel: title on the start side, the
            invitation card (photograph + pitch + CTA) on the end side. ───── */}
        <section className={styles.hero} aria-labelledby="eh-hero-title">
          <div className={styles.heroText}>
            <span className={cn(styles.eyebrow, styles.eyebrowOnBrand)}>
              {content.hero.eyebrow}
            </span>
            <Typography as="h1" id="eh-hero-title" variant="display-xl" color="inverse">
              {content.hero.title}
            </Typography>
            <Typography as="p" variant="text-lg" className={styles.heroLead}>
              {content.hero.subtitle}
            </Typography>
          </div>
          <div className={styles.heroCard}>
            <img className={styles.heroImage} src={whyJoinImage} alt="" />
            <div className={styles.heroCardBody}>
              <Typography as="h2" variant="text-lg" weight="bold">
                {content.hero.invitation.heading}
              </Typography>
              <Typography as="p" variant="text-md" color="muted">
                {content.hero.invitation.body}
              </Typography>
              <Button
                variant="primary"
                size="lg"
                href={content.hero.invitation.ctaHref}
                iconStart={<Icon name="add-circle" size="md" decorative />}
              >
                {content.hero.invitation.ctaLabel}
              </Button>
            </div>
          </div>
        </section>

        {/* ── ABOUT (segmented) ────────────────────────────────────────────── */}
        <section className={styles.section} aria-labelledby="eh-about-title">
          <SectionHeading
            eyebrow={content.about.eyebrow}
            title={content.about.title}
            titleId="eh-about-title"
          />
          <ContentSwitcher
            label={content.about.switcherLabel}
            options={aboutOptions}
            value={aboutTab}
            onValueChange={setAboutTab}
            size="lg"
            className={styles.switcher}
          />
          <AboutPanels content={content.about} active={aboutTab} />
        </section>

        {/* ── ELIGIBILITY / JOIN GUIDELINES ────────────────────────────────── */}
        <section className={styles.section} aria-labelledby="eh-eligibility-title">
          <SectionHeading
            eyebrow={content.eligibility.eyebrow}
            title={content.eligibility.title}
            titleId="eh-eligibility-title"
          />
          <div className={styles.guidelines}>
            <ContentSwitcher
              label={content.eligibility.guidelinesLabel}
              options={guidelineOptions}
              value={activeGuideline?.id ?? ''}
              onValueChange={setGuidelineTab}
              size="lg"
              className={cn(styles.switcher, styles.guidelinesSwitcher)}
            />
            {activeGuideline != null && (
              <Card effect="stroke" className={cn(styles.panel, styles.guidelinesPanel)}>
                <Typography as="h3" variant="display-md" className={styles.panelHeading}>
                  {activeGuideline.heading}
                </Typography>
                {activeGuideline.intro != null && (
                  <Typography as="p" variant="text-md" color="muted">
                    {activeGuideline.intro}
                  </Typography>
                )}
                <TickList
                  items={activeGuideline.items.map((text) => ({ id: text, text }))}
                  label={activeGuideline.heading}
                />
              </Card>
            )}
            <div className={styles.sideCta}>
              <span className={styles.sideCtaIcon}>
                <Icon name="add-circle" size="md" tone="inherit" decorative />
              </span>
              <Typography as="h3" variant="text-lg" weight="bold">
                {content.eligibility.ctaTitle}
              </Typography>
              <Typography as="p" variant="text-md" color="muted">
                {content.eligibility.ctaBody}
              </Typography>
              <Button
                variant="primary"
                href={content.eligibility.ctaHref}
                iconStart={<Icon name="add-circle" size="md" decorative />}
              >
                {content.eligibility.ctaLabel}
              </Button>
            </div>
          </div>
        </section>

        {/* ── COLLABORATION (numbered steps) ───────────────────────────────── */}
        <section className={styles.section} aria-labelledby="eh-collaboration-title">
          <SectionHeading
            eyebrow={content.collaboration.eyebrow}
            title={content.collaboration.title}
            titleId="eh-collaboration-title"
            body={content.collaboration.body}
          />
          <ol className={styles.steps} aria-label={content.collaboration.sectionLabel}>
            {content.collaboration.steps.map((step, index) => (
              <StepCard key={step.id} step={step} index={index} />
            ))}
          </ol>
        </section>

        {/* ── FINAL CTA ── brand panel with on-colour actions ──────────────── */}
        <section className={styles.finalCta} aria-labelledby="eh-final-cta-title">
          <span className={styles.finalEyebrow}>{content.finalCta.eyebrow}</span>
          <Typography
            as="h2"
            id="eh-final-cta-title"
            variant="display-md"
            align="center"
            color="inverse"
          >
            {content.finalCta.title}
          </Typography>
          <Typography as="p" variant="text-lg" align="center" className={styles.finalBody}>
            {content.finalCta.body}
          </Typography>
          <div className={styles.finalCtaActions}>
            <Button
              variant="primary"
              size="lg"
              onColor
              href={content.finalCta.primaryCtaHref}
              iconStart={<Icon name="add-circle" size="md" decorative />}
            >
              {content.finalCta.primaryCtaLabel}
            </Button>
            <Button
              variant="secondary"
              size="lg"
              href={content.finalCta.secondaryCtaHref}
              iconStart={<Icon name="discover-circle" size="md" decorative />}
            >
              {content.finalCta.secondaryCtaLabel}
            </Button>
          </div>
        </section>
      </Container>
    </div>
  );
}
